import { BusinessRules, type ConfigCreate, type ConfigKind, type ConfigPatch, type ConfigPublish, type FxCreate, ProposalTemplate, RateCardConfig } from "@contracts";
import type { z, ZodType } from "zod";
import { asService, asUser } from "@/lib/db";
import { ApiError, fromZod } from "./errors";
import { audit } from "./leads";

const KIND: Record<ConfigKind, { table: "rate_cards" | "rule_sets"; rule: string | null; schema: ZodType; single: boolean }> = {
  "rate-cards": { table: "rate_cards", rule: null, schema: RateCardConfig, single: true }, "business-rules": { table: "rule_sets", rule: "business_rules", schema: BusinessRules, single: true }, templates: { table: "rule_sets", rule: "proposal_template", schema: ProposalTemplate, single: false },
};
export const kindOf = (k: string | undefined) => KIND[k as ConfigKind] ?? (() => { throw new ApiError("NOT_FOUND"); })();
type K = ReturnType<typeof kindOf>;
const cols = (k: K) => `id, version, status, config_json as config, updated_at as "updatedAt", published_at as "publishedAt"${k.rule ? "" : `, base_currency as "baseCurrency", owner_approved_at as "ownerApprovedAt"`}`;
const only = (k: K) => (k.rule ? `kind='${k.rule}'` : "true");
const valid = (k: K, config: unknown) => { const p = k.schema.safeParse(config); if (!p.success) throw fromZod(p.error); return JSON.stringify(p.data); };
export interface ConfigView { id: string; version: string; status: "draft" | "published" | "archived"; config: unknown; updatedAt: string; publishedAt: string | null; baseCurrency?: string; ownerApprovedAt?: string | null }

export const listConfig = (u: string, k: K) => asUser(u, async (tx) => ({ items: await tx.query<ConfigView>(`select ${cols(k)} from public.${k.table} where ${only(k)} order by created_at desc limit 100`) }));
export const createConfig = (u: string, k: K, b: z.infer<typeof ConfigCreate>) => asUser(u, async (tx) => {
  const config = valid(k, b.config);
  const r = k.rule ? await tx.one<ConfigView>(`insert into public.rule_sets (kind, version, config_json) values ($1,$2,$3) returning ${cols(k)}`, [k.rule, b.version, config]) : await tx.one<ConfigView>(`insert into public.rate_cards (version, base_currency, config_json) values ($1,$2,$3) returning ${cols(k)}`, [b.version, b.baseCurrency ?? "USD", config]);
  await audit(tx, u, "config.created", k.rule ?? k.table, r!.id, { version: b.version }); return r;
}).catch((e) => { throw (e as { code?: string }).code === "23505" ? new ApiError("VALIDATION", { version: "taken" }) : e; });
const loadDraft = async (tx: Parameters<typeof audit>[0], k: K, id: string, expected: string) => {
  const r = await tx.one<ConfigView>(`select ${cols(k)} from public.${k.table} where id=$1 and ${only(k)} for update`, [id]); if (!r) throw new ApiError("NOT_FOUND");
  if (r.status !== "draft") throw new ApiError("CONFLICT"); if (Date.parse(r.updatedAt) !== Date.parse(expected)) throw new ApiError("STALE_VERSION"); return r;
};
export const patchConfig = (u: string, k: K, id: string, b: z.infer<typeof ConfigPatch>) => asUser(u, async (tx) => { const config = valid(k, b.config); await loadDraft(tx, k, id, b.expectedUpdatedAt); const r = await tx.one<ConfigView>(`update public.${k.table} set config_json=$2 where id=$1 returning ${cols(k)}`, [id, config]); await audit(tx, u, "config.edited", k.rule ?? k.table, id); return r; });
export const deleteConfig = (u: string, k: K, id: string) => asUser(u, async (tx) => { if (!(await tx.one(`delete from public.${k.table} where id=$1 and status='draft' and ${only(k)} returning id`, [id]))) throw new ApiError("NOT_FOUND"); await audit(tx, u, "config.deleted", k.rule ?? k.table, id); return null; });
/** Publishing replaces the current version. Reports made earlier keep their own copy of the old one. */
export const publishConfig = (u: string, k: K, id: string, b: z.infer<typeof ConfigPublish>) => asUser(u, async (tx) => {
  const d = await loadDraft(tx, k, id, b.expectedUpdatedAt); valid(k, d.config);
  if (k.single) await tx.query(`update public.${k.table} set status='archived' where status='published' and ${only(k)}`);
  const r = await tx.one<ConfigView>(`update public.${k.table} set status='published', published_at=now()${k.rule ? "" : `, owner_approved_at=${b.ownerApproved ? "now()" : "null"}`} where id=$1 returning ${cols(k)}`, [id]);
  await audit(tx, u, "config.published", k.rule ?? k.table, id, { version: d.version, ownerApproved: b.ownerApproved }); return r;
});
export const archiveConfig = (u: string, k: K, id: string) => asUser(u, async (tx) => { if (!(await tx.one(`update public.${k.table} set status='archived' where id=$1 and status='published' and ${only(k)} returning id`, [id]))) throw new ApiError("NOT_FOUND"); await audit(tx, u, "config.archived", k.rule ?? k.table, id); return null; });
export const listFx = (u: string) => asUser(u, async (tx) => ({ items: await tx.query(`select id, base, quote, trim_scale(decimal_rate)::text as rate, effective_at as "effectiveAt", source_label as "sourceLabel" from public.fx_rates order by effective_at desc, created_at desc limit 50`) }));
export const addFx = (u: string, b: z.infer<typeof FxCreate>) => asUser(u, async (tx) => { const r = await tx.one<{ id: string }>("insert into public.fx_rates (base, quote, decimal_rate, effective_at, source_label) values ($1,$2,$3,$4,$5) returning id", [b.base, b.quote, b.rate, b.effectiveAt, b.sourceLabel]); await audit(tx, u, "fx.created", "fx_rates", r!.id, { base: b.base, quote: b.quote, rate: b.rate }); return r; });

/** Queue health without addresses, owners or inputs. */
export const jobHealth = () => asService(async (tx) => ({
  byStatus: await tx.query("select kind, status, count(*)::int as count from public.jobs group by 1,2 order by 1,2"),
  oldestQueuedSeconds: (await tx.one<{ s: number | null }>("select extract(epoch from now()-min(created_at))::int as s from public.jobs where status='queued'"))?.s ?? 0,
  failures: await tx.query(`select id, kind, error_code as "errorCode", attempts, finished_at as "finishedAt" from public.jobs where status='failed' order by finished_at desc limit 25`),
}));
export const metrics = () => asService(async (tx) => ({
  reports: await tx.query("select kind, count(*)::int as total, count(*) filter (where created_at > now() - interval '7 days')::int as week, count(*) filter (where status='partial')::int as partial from public.reports group by 1 order by 1"),
  completion: await tx.query("select kind, count(*) filter (where status in ('succeeded','partial'))::int as done, count(*) filter (where status not in ('queued','running'))::int as ended from public.jobs where kind in ('website_audit','competitor_audit') group by 1 order by 1"),
  leads: await tx.query("select status, count(*)::int as count from public.leads group by 1 order by 1"), proposals: await tx.query("select status, count(*)::int as count from public.proposals group by 1 order by 1"),
  returning: (await tx.one<{ n: number }>("select count(*)::int as n from (select owner_id from public.reports where owner_id is not null group by 1 having count(distinct created_at::date) > 1) x"))!.n,
}));
export const listAudit = (u: string) => asUser(u, async (tx) => ({ items: await tx.query(`select id, action, target_type as "targetType", actor_id as "actorId", created_at as "createdAt" from public.audit_events order by id desc limit 50`) }));
export const listStaff = () => asService(async (tx) => ({ items: await tx.query(`select s.user_id as id, s.role, coalesce(nullif(p.display_name,''), u.email) as name from public.staff_members s join auth.users u on u.id=s.user_id left join public.profiles p on p.user_id=s.user_id where s.active order by 3`) }));
