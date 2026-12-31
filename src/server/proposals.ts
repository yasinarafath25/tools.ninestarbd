import type { AcceptRequest, ClientInput, Currency, EstimateResult, ImportRequest, Locale, ProposalCreate, ProposalPatch, WebsiteResult, BusinessResult, CompetitorResult } from "@contracts";
import { ACCEPT_TEXT_VERSION, ProposalContent, ProposalTemplate } from "@contracts";
import type { z } from "zod";
import { findingTitle } from "@/features/website-audit/doc";
import { lineLabel } from "@/features/cost-calculator/doc";
import { emptyContent, totals, TotalsError } from "@/features/proposal/totals";
import type { ClientView, ProposalView, SharedView } from "@/features/proposal/types";
import { messagesFor } from "@/i18n/messages";
import { asService, asUser, type Tx } from "@/lib/db";
import { makeKit } from "@/lib/report/kit";
import { hashToken, newToken } from "@/lib/security/tokens";
import { storage } from "@/lib/storage";
import { ApiError } from "./errors";
import { consume, type Ctx, once } from "./handler";
import { findReport, toView } from "./reports";

const sums = (c: ProposalContent) => { try { return totals(c.pricing); } catch (e) { throw e instanceof TotalsError ? new ApiError("VALIDATION", { [e.field]: e.reason }) : e; } };
const page = (q: URLSearchParams) => ({ limit: Math.min(100, Math.max(1, Number(q.get("limit")) || 50)), offset: Math.min(10_000, Math.max(0, Number(q.get("offset")) || 0)) });
type Uid = string;

// ---- clients (all through RLS)
const CLIENT = "id, name, company, email";
export const listClients = (u: Uid, q: URLSearchParams) => asUser(u, async (tx) => { const p = page(q); return { items: await tx.query<ClientView>(`select ${CLIENT} from public.clients order by created_at desc, id limit $1 offset $2`, [p.limit, p.offset]) }; });
export const createClient = (c: Ctx<z.infer<typeof ClientInput>>) => asService(async (tx) => once(tx, c.idempotency, async () => (await tx.one<ClientView>(`insert into public.clients (owner_id, name, company, email) values ($1,$2,$3,$4) returning ${CLIENT}`, [c.userId, c.body.name, c.body.company, c.body.email]))!));
export const updateClient = (u: Uid, id: string, b: z.infer<typeof ClientInput>) => asUser(u, async (tx) => { const r = await tx.one<ClientView>(`update public.clients set name=$2, company=$3, email=$4 where id=$1 returning ${CLIENT}`, [id, b.name, b.company, b.email]); if (!r) throw new ApiError("NOT_FOUND"); return r; });
export const deleteClient = (u: Uid, id: string) => asUser(u, async (tx) => { if (!(await tx.one("delete from public.clients where id=$1 returning id", [id]))) throw new ApiError("NOT_FOUND"); return null; }).catch((e) => { throw (e as { code?: string }).code === "23503" ? new ApiError("IN_USE") : e; });

// ---- proposals
export const listTemplates = (u: Uid) => asUser(u, async (tx) => ({ items: (await tx.query<{ id: string; config_json: unknown }>("select id, config_json from public.rule_sets where kind='proposal_template' and status='published' order by created_at")).flatMap((r) => { const t = ProposalTemplate.safeParse(r.config_json); return t.success ? [{ id: r.id, name: t.data.name }] : []; }) }));
export const listProposals = (u: Uid, q: URLSearchParams) => asUser(u, async (tx) => { const p = page(q); return { items: await tx.query(`select p.id, p.title, p.status, c.name as "clientName", p.updated_at as "updatedAt", (select max(revision_no) from public.proposal_revisions r where r.proposal_id=p.id and r.state='published') as "publishedRevision" from public.proposals p join public.clients c on c.id=p.client_id order by p.updated_at desc, p.id limit $1 offset $2`, [p.limit, p.offset]) }; });
export const createProposal = (c: Ctx<z.infer<typeof ProposalCreate>>) => asService((tx) => once(tx, c.idempotency, async () => {
  if (!(await tx.one("select 1 from public.clients where id=$1 and owner_id=$2", [c.body.clientId, c.userId]))) throw new ApiError("VALIDATION", { clientId: "not_found" });
  let content = emptyContent();
  if (c.body.templateId) {
    const t = await tx.one<{ config_json: unknown }>("select config_json from public.rule_sets where id=$1 and kind='proposal_template' and status='published'", [c.body.templateId]), parsed = ProposalTemplate.safeParse(t?.config_json);
    if (!parsed.success) throw new ApiError("VALIDATION", { templateId: "not_found" });
    const { name: _name, ...rest } = parsed.data; content = rest;
  }
  const p = await tx.one<{ id: string }>("insert into public.proposals (owner_id, client_id, title) values ($1,$2,$3) returning id", [c.userId, c.body.clientId, c.body.title]);
  await tx.query("insert into public.proposal_revisions (proposal_id, revision_no, content_json, currency) values ($1,1,$2,$3)", [p!.id, JSON.stringify(content), c.body.currency]);
  return { id: p!.id };
}));

interface RevRow { id: string; revision_no: number; state: "draft" | "published"; content_json: ProposalContent; currency: Currency; lock_version: number; published_at: string | null }
export const readProposal = (u: Uid, id: string) => asUser(u, async (tx): Promise<ProposalView> => {
  const p = await tx.one<{ id: string; title: string; status: ProposalView["status"]; cid: string; name: string; company: string; email: string | null }>("select p.id, p.title, p.status, c.id as cid, c.name, c.company, c.email from public.proposals p join public.clients c on c.id=p.client_id where p.id=$1", [id]);
  if (!p) throw new ApiError("NOT_FOUND");
  const revs = await tx.query<RevRow>("select id, revision_no, state, content_json, currency, lock_version, published_at from public.proposal_revisions where proposal_id=$1 order by revision_no desc", [id]), draft = revs.find((r) => r.state === "draft");
  const shares = await tx.query<{ id: string; revision_id: string; expires_at: string; revoked_at: string | null; name: string | null; accepted_at: string | null }>("select s.id, s.revision_id, s.expires_at, s.revoked_at, a.name, a.accepted_at from public.share_links s left join public.acceptance_events a on a.share_link_id=s.id where s.revision_id = any($1::uuid[]) order by s.created_at desc", [revs.map((r) => r.id)]);
  const imports = draft ? await tx.query<{ id: string; snapshot_json: { kind: string; title: string; createdAt: string } }>("select id, snapshot_json from public.proposal_imports where revision_id=$1 order by created_at", [draft.id]) : [];
  const soft = (c: ProposalContent) => { try { return totals(c.pricing); } catch { return { subtotalMinor: 0, discountMinor: 0, taxMinor: 0, totalMinor: 0 }; } };
  return {
    id: p.id, title: p.title, status: p.status, client: { id: p.cid, name: p.name, company: p.company, email: p.email }, lockVersion: revs[0]?.lock_version ?? 1,
    draft: draft ? { id: draft.id, revisionNo: draft.revision_no, currency: draft.currency, content: draft.content_json, totals: soft(draft.content_json), lockVersion: draft.lock_version, imports: imports.map((i) => ({ id: i.id, kind: i.snapshot_json.kind, title: i.snapshot_json.title, createdAt: i.snapshot_json.createdAt })) } : null,
    revisions: revs.filter((r) => r.state === "published").map((r) => ({ id: r.id, revisionNo: r.revision_no, currency: r.currency, content: r.content_json, totals: totals(r.content_json.pricing), publishedAt: r.published_at!, shares: shares.filter((s) => s.revision_id === r.id).map((s) => ({ id: s.id, expiresAt: s.expires_at, revokedAt: s.revoked_at, accepted: s.accepted_at ? { name: s.name!, acceptedAt: s.accepted_at } : null })) })),
  };
});
/** Locks the proposal for its owner, so edits, imports and publishing happen one at a time. */
async function own(tx: Tx, u: Uid, id: string) { const p = await tx.one<{ id: string }>("select id from public.proposals where id=$1 and owner_id=$2 for update", [id, u]); if (!p) throw new ApiError("NOT_FOUND"); }
const latest = async (tx: Tx, id: string) => (await tx.one<RevRow>("select id, revision_no, state, content_json, currency, lock_version, published_at from public.proposal_revisions where proposal_id=$1 order by revision_no desc limit 1", [id]))!;
/** Returns the open draft. After publication the first edit starts the next revision; the published one is never touched. */
async function openDraft(tx: Tx, id: string, lockVersion?: number): Promise<RevRow> {
  const r = await latest(tx, id);
  if (lockVersion !== undefined && r.lock_version !== lockVersion) throw new ApiError("STALE_VERSION");
  if (r.state === "draft") return r;
  const d = await tx.one<RevRow>("insert into public.proposal_revisions (proposal_id, revision_no, content_json, currency, lock_version) values ($1,$2,$3,$4,$5) returning id, revision_no, state, content_json, currency, lock_version, published_at", [id, r.revision_no + 1, JSON.stringify(r.content_json), r.currency, r.lock_version]);
  await tx.query("insert into public.proposal_imports (revision_id, source_report_id, snapshot_json) select $1, source_report_id, snapshot_json from public.proposal_imports where revision_id=$2", [d!.id, r.id]);
  return d!;
}
const saveDraft = (tx: Tx, d: RevRow, content: ProposalContent, currency: Currency) => tx.query("update public.proposal_revisions set content_json=$2, currency=$3, lock_version=lock_version+1 where id=$1", [d.id, JSON.stringify(content), currency]);

export async function patchProposal(u: Uid, id: string, b: z.infer<typeof ProposalPatch>) {
  await asService(async (tx) => {
    await own(tx, u, id);
    if (b.clientId && !(await tx.one("select 1 from public.clients where id=$1 and owner_id=$2", [b.clientId, u]))) throw new ApiError("VALIDATION", { clientId: "not_found" });
    if (b.content) sums(b.content);
    const d = await openDraft(tx, id, b.lockVersion);
    await saveDraft(tx, d, b.content ?? d.content_json, b.currency ?? d.currency);
    await tx.query("update public.proposals set title=coalesce($2,title), client_id=coalesce($3,client_id) where id=$1", [id, b.title ?? null, b.clientId ?? null]);
  });
  return readProposal(u, id);
}
async function filesOf(tx: Tx, where: string, args: unknown[]) { return (await tx.query<{ storage_path: string }>(`select f.storage_path from public.report_files f join public.proposal_revisions r on r.id=f.revision_id where ${where}`, args)).map((x) => x.storage_path); }
export async function deleteProposal(u: Uid, id: string) {
  const files = await asService(async (tx) => { await own(tx, u, id); const f = await filesOf(tx, "r.proposal_id=$1", [id]); await tx.query("delete from public.proposals where id=$1", [id]); return f; });
  await storage().remove(files); return null;
}
/** Copies what the report said at this moment. Later changes to the report, or its deletion, do not reach the proposal. */
export async function importReport(c: Ctx<z.infer<typeof ImportRequest> & { locale: Locale }>, id: string) {
  await asService(async (tx) => {
    await own(tx, c.userId, id);
    const row = await findReport(tx, c.body.reportId, c); if (row.owner_id !== c.userId) throw new ApiError("NOT_FOUND");
    const { id: _id, ...snapshot } = toView(row), d = await openDraft(tx, id), content = structuredClone(d.content_json), k = makeKit(c.body.locale, messagesFor(c.body.locale)); let currency = d.currency;
    if (Number((await tx.one<{ n: number }>("select count(*)::int as n from public.proposal_imports where revision_id=$1", [d.id]))!.n) >= 10) throw new ApiError("VALIDATION", { reportId: "too_many" });
    const points = row.kind === "website" || row.kind === "competitor" ? (row.result_json as WebsiteResult | CompetitorResult).findings.filter((f) => f.severity !== "info").map((f) => findingTitle(k, f)) : row.kind === "business" ? (row.result_json as BusinessResult).recommendations.map((r) => k.t(`business.solutions.${r.solution}.t`)) : [];
    if (points.length) content.problem = `${content.problem}${content.problem ? "\n\n" : ""}${points.map((p) => `• ${p}`).join("\n")}`.slice(0, 6000);
    if (row.kind === "estimate") {
      const e = row.result_json as EstimateResult, side = c.body.pricing;
      for (const l of e.lines) { const label = lineLabel(k, l.key).slice(0, 500); if (!content.scope.includes(label) && content.scope.length < 40) content.scope.push(label); }
      if (side !== "none") {
        if (content.pricing.lines.length && currency !== e.currency) throw new ApiError("CURRENCY_MISMATCH");
        currency = e.currency; const amounts = [...e.lines.map((l) => [lineLabel(k, l.key), l.amount[side]] as const), [k.t("proposal.contingency"), e.contingency[side]] as const].filter(([, m]) => m > 0);
        if (content.pricing.lines.length + amounts.length > 50) throw new ApiError("VALIDATION", { reportId: "too_many_lines" });
        content.pricing.lines.push(...amounts.map(([label, unitMinor]) => ({ label: label.slice(0, 200), quantity: 1, unitMinor })));
      }
    }
    const valid = ProposalContent.parse(content); sums(valid); await saveDraft(tx, d, valid, currency);
    await tx.query("insert into public.proposal_imports (revision_id, source_report_id, snapshot_json) values ($1,$2,$3)", [d.id, row.id, JSON.stringify(snapshot)]);
  });
  return readProposal(c.userId, id);
}
export async function publishProposal(u: Uid, id: string, lockVersion: number) {
  await asService(async (tx) => {
    await own(tx, u, id); const r = await latest(tx, id);
    if (r.state !== "draft") throw new ApiError("CONFLICT"); if (r.lock_version !== lockVersion) throw new ApiError("STALE_VERSION");
    const content = ProposalContent.parse(r.content_json); if (!content.pricing.lines.length || !content.deliverables.length) throw new ApiError("REVISION_INVALID");
    if (content.validUntil && content.validUntil < new Date().toISOString().slice(0, 10)) throw new ApiError("PROPOSAL_EXPIRED");
    await tx.query("update public.proposal_revisions set state='published', published_at=now(), total_minor=$2 where id=$1", [r.id, sums(content).totalMinor]); await tx.query("update public.proposals set status='published' where id=$1", [id]);
  });
  return readProposal(u, id);
}
export async function ownedRevision(tx: Tx, u: Uid, id: string) { const r = await tx.one<{ id: string; proposal_id: string }>("select r.id, r.proposal_id from public.proposal_revisions r join public.proposals p on p.id=r.proposal_id where r.id=$1 and p.owner_id=$2 and r.state='published'", [id, u]); if (!r) throw new ApiError("NOT_FOUND"); return r; }

// ---- sharing
export const shareRevision = (u: Uid, id: string, expiresAt: string) => asService(async (tx) => {
  await ownedRevision(tx, u, id); const ms = Date.parse(expiresAt) - Date.now(); if (ms < 60_000 || ms > 181 * 86_400_000) throw new ApiError("VALIDATION", { expiresAt: "range" });
  await consume(tx, `share:${u}`, 60, 3600); const token = newToken();
  const s = await tx.one<{ id: string }>("insert into public.share_links (revision_id, token_hash, expires_at) values ($1,$2,$3) returning id", [id, hashToken(token), expiresAt]); return { id: s!.id, token };
});
export const revokeShare = (u: Uid, id: string) => asService(async (tx) => {
  const s = await tx.one("update public.share_links s set revoked_at=coalesce(s.revoked_at, now()) from public.proposal_revisions r, public.proposals p where s.id=$1 and r.id=s.revision_id and p.id=r.proposal_id and p.owner_id=$2 returning s.id", [id, u]); if (!s) throw new ApiError("NOT_FOUND"); return null;
});
async function openShare(tx: Tx, token: string, lock = false) {
  if (!/^[\w-]{43}$/.test(token)) throw new ApiError("NOT_FOUND");
  const s = await tx.one<{ id: string; revision_id: string; proposal_id: string; expires_at: string; revision_no: number; content_json: ProposalContent; currency: Currency; published_at: string; title: string; name: string; company: string }>(
    `select s.id, s.revision_id, r.proposal_id, s.expires_at, r.revision_no, r.content_json, r.currency, r.published_at, p.title, c.name, c.company from public.share_links s join public.proposal_revisions r on r.id=s.revision_id join public.proposals p on p.id=r.proposal_id join public.clients c on c.id=p.client_id
     where s.token_hash=$1 and s.revoked_at is null and s.expires_at > now() and r.state='published'${lock ? " for update of s" : ""}`, [hashToken(token)]);
  if (!s) throw new ApiError("NOT_FOUND"); // unknown, revoked and expired links look the same
  const a = await tx.one<{ name: string; accepted_at: string }>("select name, accepted_at from public.acceptance_events where share_link_id=$1 and revision_id=$2", [s.id, s.revision_id]);
  return { ...s, accepted: a && { name: a.name, acceptedAt: a.accepted_at }, expired: !!s.content_json.validUntil && s.content_json.validUntil < new Date().toISOString().slice(0, 10) };
}
export const readShared = (token: string) => asService(async (tx): Promise<SharedView> => { const s = await openShare(tx, token); return { title: s.title, client: { name: s.name, company: s.company }, revisionNo: s.revision_no, currency: s.currency, content: s.content_json, totals: totals(s.content_json.pricing), publishedAt: s.published_at, expiresAt: s.expires_at, expired: s.expired, accepted: s.accepted }; });
export const acceptShared = (token: string, b: z.infer<typeof AcceptRequest>) => asService(async (tx) => {
  const s = await openShare(tx, token, true); if (s.accepted) return s.accepted; if (s.expired) throw new ApiError("PROPOSAL_EXPIRED");
  const a = await tx.one<{ name: string; accepted_at: string }>("insert into public.acceptance_events (revision_id, share_link_id, name, consent_text_version) values ($1,$2,$3,$4) returning name, accepted_at", [s.revision_id, s.id, b.name, ACCEPT_TEXT_VERSION]);
  await tx.query("update public.proposals set status='accepted' where id=$1", [s.proposal_id]); return { name: a!.name, acceptedAt: a!.accepted_at };
});
