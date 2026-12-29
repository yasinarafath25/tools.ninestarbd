import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ProposalView, SharedView } from "@/features/proposal/types";
import { emptyContent } from "@/features/proposal/totals";
import { DELETE as delClient, PATCH as patchClient } from "@/app/api/v1/clients/[id]/route";
import { GET as listClients, POST as addClient } from "@/app/api/v1/clients/route";
import { POST as addEstimate } from "@/app/api/v1/estimates/route";
import { GET as getJob } from "@/app/api/v1/jobs/[id]/route";
import { GET as templates } from "@/app/api/v1/proposal-templates/route";
import { POST as importIt } from "@/app/api/v1/proposals/[id]/import/route";
import { POST as publish } from "@/app/api/v1/proposals/[id]/publish/route";
import { DELETE as del, GET as read, PATCH as patch } from "@/app/api/v1/proposals/[id]/route";
import { GET as list, POST as create } from "@/app/api/v1/proposals/route";
import { DELETE as delReport } from "@/app/api/v1/reports/[id]/route";
import { POST as pdf } from "@/app/api/v1/revisions/[id]/pdf/route";
import { POST as share } from "@/app/api/v1/revisions/[id]/share/route";
import { POST as accept } from "@/app/api/v1/shared/[token]/accept/route";
import { GET as shared } from "@/app/api/v1/shared/[token]/route";
import { DELETE as revoke } from "@/app/api/v1/shares/[id]/route";
import { closePool } from "@/lib/db";
import { closeWorkerPool } from "@worker/db";
import { handlers, shutdownHandlers } from "@worker/handlers";
import { runJob } from "@worker/queue/runner";
import { seedDev } from "../../scripts/seed-dev";
import { call, newUser } from "./helpers";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
let A: Awaited<ReturnType<typeof newUser>>, B: typeof A, clientId: string;
beforeAll(async () => { await admin.connect(); await seedDev(process.env.ADMIN_DATABASE_URL!); A = await newUser(); B = await newUser(); clientId = (await call<{ id: string }>(addClient, { cookie: A.cookie, body: { name: "Client", company: "Co", email: "c@example.test" } })).data.id; });
afterAll(async () => { await shutdownHandlers(); await closePool(); await closeWorkerPool(); await admin.end(); });
const content = (unitMinor = 10000) => ({ ...emptyContent(), problem: "p", deliverables: ["d"], pricing: { lines: [{ label: "Work", quantity: 2, unitMinor }], discount: { type: "percent", bps: 1000 }, tax: { label: "VAT", bps: 500 } } });
const make = async (o: object = {}) => (await call<{ id: string }>(create, { cookie: A.cookie, body: { clientId, title: "Site", currency: "USD", ...o } })).data.id;
const at = (id: string, o: object = {}) => ({ params: { id }, cookie: A.cookie, ...o }), get = async (id: string) => (await call<ProposalView>(read, at(id))).data;
async function published() { const id = await make(); await call(patch, at(id, { method: "PATCH", body: { content: content(), lockVersion: 1 } })); const r = await call<ProposalView>(publish, at(id, { body: { lockVersion: 2 } })); return { id, view: r.data, rev: r.data.revisions[0]! }; }
const soon = (ms = 86_400_000) => new Date(Date.now() + ms).toISOString();
const newShare = async (rev: string) => (await call<{ id: string; token: string }>(share, at(rev, { body: { expiresAt: soon() } }))).data;
const open = (token: string) => call<SharedView>(shared, { params: { token } }), yes = (token: string, name = "Rahim Uddin") => call<{ name: string; acceptedAt: string }>(accept, { params: { token }, body: { name, confirmed: true } });

describe("ownership (P01)", () => {
  it("gives owners full use and everyone else nothing", async () => {
    const id = await make(), b = { cookie: B.cookie };
    expect((await get(id)).draft).toMatchObject({ revisionNo: 1, lockVersion: 1 });
    expect((await call(read, at(id, b))).status).toBe(404); expect((await call(read, { params: { id } })).status).toBe(401); expect((await call(patch, at(id, { ...b, method: "PATCH", body: { title: "x", lockVersion: 1 } }))).status).toBe(404);
    expect((await call(publish, at(id, { ...b, body: { lockVersion: 1 } }))).status).toBe(404); expect((await call(del, at(id, { ...b, method: "DELETE", body: {} }))).status).toBe(404);
    expect((await call(patchClient, at(clientId, { ...b, method: "PATCH", body: { name: "x" } }))).status).toBe(404); expect((await call(delClient, at(clientId, { ...b, method: "DELETE", body: {} }))).status).toBe(404);
    expect((await call(create, { ...b, body: { clientId, title: "x", currency: "USD" } })).status).toBe(400); expect((await call<{ items: unknown[] }>(list, b)).data.items).toEqual([]); expect((await call<{ items: unknown[] }>(listClients, b)).data.items).toEqual([]);
    expect((await call(delClient, at(clientId, { method: "DELETE", body: {} }))).error?.code).toBe("IN_USE"); expect((await call(del, at(id, { method: "DELETE", body: {} }))).status).toBe(200); expect((await call(read, at(id))).status).toBe(404);
  });
  it("starts from a published template and blocks lost updates", async () => {
    const t = (await call<{ items: { id: string; name: string }[] }>(templates, { cookie: A.cookie })).data.items; expect(t).toHaveLength(2); const id = await make({ templateId: t[0]!.id }); expect((await get(id)).draft!.content.deliverables.length).toBeGreaterThan(0);
    const save = () => call(patch, at(id, { method: "PATCH", body: { title: "New", lockVersion: 1 } })); const both = await Promise.all([save(), save()]); expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});
describe("imports (P02)", () => {
  const est = { projectType: "website", features: ["cms"], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "custom", complexity: "standard", maintenance: "none", currency: "BDT", locale: "en" };
  it("snapshots an owned report, never the source, and only for its owner", async () => {
    const rep = (await call<{ id: string }>(addEstimate, { cookie: A.cookie, body: est })).data.id, before = (await admin.query("select result_json, input_json from reports where id=$1", [rep])).rows[0], id = await make();
    const theirs = (await call<{ id: string }>(addEstimate, { cookie: B.cookie, body: est })).data.id; expect((await call(importIt, at(id, { body: { reportId: theirs } }))).status).toBe(404);
    const anon = (await call<{ id: string; accessToken: string }>(addEstimate, { body: est })).data; expect((await call(importIt, at(id, { token: anon.accessToken, body: { reportId: anon.id } }))).status).toBe(404);
    const v = (await call<ProposalView>(importIt, at(id, { body: { reportId: rep, pricing: "high", locale: "en" } }))).data; expect(v.draft!.currency).toBe("BDT"); expect(v.draft!.totals.totalMinor).toBe(before.result_json.total.high); expect(v.draft!.imports).toHaveLength(1);
    expect((await admin.query("select result_json, input_json from reports where id=$1", [rep])).rows[0]).toEqual(before);
    await call(delReport, at(rep, { method: "DELETE", body: {} })); expect((await get(id)).draft!.imports).toHaveLength(1); expect((await admin.query("select source_report_id from proposal_imports where revision_id=$1", [v.draft!.id])).rows[0].source_report_id).toBeNull();
    const usd = (await call<{ id: string }>(addEstimate, { cookie: A.cookie, body: { ...est, currency: "USD" } })).data.id; expect((await call(importIt, at(id, { body: { reportId: usd, pricing: "low" } }))).error?.code).toBe("CURRENCY_MISMATCH"); expect((await call(importIt, at(id, { body: { reportId: usd } }))).status).toBe(200);
  });
});
describe("totals and publishing (P03, P04)", () => {
  it("computes totals on the server and refuses invented or invalid ones", async () => {
    const id = await make(), put = (c: object) => call(patch, at(id, { method: "PATCH", body: { content: c, lockVersion: 1 } }));
    expect((await put({ ...content(), totalMinor: 1 })).status).toBe(400); expect((await put({ ...content(), pricing: { ...content().pricing, discount: { type: "amount", minor: 99_999_999 } } })).error?.fieldErrors).toHaveProperty(["content.pricing.discount"]);
    expect((await call(publish, at(id, { body: { lockVersion: 1 } }))).error?.code).toBe("REVISION_INVALID"); const { rev } = await published(); expect(rev.totals).toEqual({ subtotalMinor: 20000, discountMinor: 2000, taxMinor: 900, totalMinor: 18900 });
    expect((await admin.query("select total_minor from proposal_revisions where id=$1", [rev.id])).rows[0].total_minor).toBe(18900);
  });
  it("never changes a published revision: the next edit opens a new draft", async () => {
    const { id, view, rev } = await published(); expect(view).toMatchObject({ status: "published", draft: null }); expect((await call(publish, at(id, { body: { lockVersion: view.lockVersion } }))).error?.code).toBe("CONFLICT");
    const edited = (await call<ProposalView>(patch, at(id, { method: "PATCH", body: { content: content(50000), lockVersion: view.lockVersion } }))).data; expect(edited.draft).toMatchObject({ revisionNo: 2 }); expect(edited.revisions[0]).toEqual(rev);
    const two = (await call<ProposalView>(publish, at(id, { body: { lockVersion: edited.draft!.lockVersion } }))).data; expect(two.revisions.map((r) => [r.revisionNo, r.totals.totalMinor])).toEqual([[2, 94500], [1, 18900]]);
  });
  it("prints published revisions only, for the owner only", { timeout: 60_000 }, async () => {
    const { id, rev } = await published(); expect((await call(pdf, at(rev.id, { cookie: B.cookie, body: { locale: "en" } }))).status).toBe(404); await call(patch, at(id, { method: "PATCH", body: { title: "t2", lockVersion: 2 } })); const d = (await get(id)).draft!; expect((await call(pdf, at(d.id, { body: { locale: "en" } }))).status).toBe(404);
    const j = (await call<{ jobId: string }>(pdf, at(rev.id, { body: { locale: "bn" } }))).data.jobId; await runJob(j, handlers); expect((await call<{ status: string; fileUrl: string }>(getJob, at(j))).data).toMatchObject({ status: "succeeded", fileUrl: expect.stringContaining("sig=") });
  });
});
describe("sharing and acceptance (P05, P06)", () => {
  it("shows the exact revision without private data and stores only a hash", async () => {
    const { rev } = await published(), s = await newShare(rev.id), r = await open(s.token); expect(r.status).toBe(200); expect(r.data).toMatchObject({ revisionNo: 1, totals: { totalMinor: 18900 }, accepted: null }); expect(r.res.headers.get("x-robots-tag")).toContain("noindex"); expect(JSON.stringify(r.data)).not.toMatch(/c@example\.test|owner|snapshot/);
    expect(JSON.stringify((await admin.query("select * from share_links where id=$1", [s.id])).rows)).not.toContain(s.token); expect((await call(share, at(rev.id, { cookie: B.cookie, body: { expiresAt: soon() } }))).status).toBe(404);
    for (const e of [soon(-1000), soon(400 * 86_400_000)]) expect((await call(share, at(rev.id, { body: { expiresAt: e } }))).status).toBe(400);
  });
  it("records one acceptance for the exact revision, however often it is sent", async () => {
    const { id, rev } = await published(), s = await newShare(rev.id); expect((await call(accept, { params: { token: s.token }, body: { name: "x", confirmed: false } })).status).toBe(400); expect((await call(accept, { params: { token: s.token }, body: { name: " ", confirmed: true } })).status).toBe(400);
    const many = await Promise.all([yes(s.token), yes(s.token), yes(s.token, "Someone Else")]); expect(new Set(many.map((r) => JSON.stringify(r.data))).size).toBe(1);
    const rows = (await admin.query("select revision_id, consent_text_version from acceptance_events where share_link_id=$1", [s.id])).rows; expect(rows).toEqual([{ revision_id: rev.id, consent_text_version: "accept-1.0" }]); expect((await get(id)).status).toBe("accepted");
  });
  it("denies revoked, expired and unknown links alike, and lapsed proposals", async () => {
    const { id, rev } = await published(), s = await newShare(rev.id); expect((await call(revoke, at(s.id, { cookie: B.cookie, method: "DELETE", body: {} }))).status).toBe(404); expect((await call(revoke, at(s.id, { method: "DELETE", body: {} }))).status).toBe(200);
    const e = await newShare(rev.id); await admin.query("update share_links set expires_at=now() - interval '1 second' where id=$1", [e.id]); for (const t of [s.token, e.token, "A".repeat(43), "short"]) { expect((await open(t)).error?.code).toBe("NOT_FOUND"); expect((await yes(t)).error?.code).toBe("NOT_FOUND"); }
    const old = randomUUID(); await admin.query("insert into proposal_revisions (id, proposal_id, revision_no, state, content_json, currency, published_at) values ($1,$2,9,'published',$3,'USD',now())", [old, id, JSON.stringify({ ...content(), validUntil: "2020-01-01" })]); const o = await newShare(old); expect((await open(o.token)).data.expired).toBe(true); expect((await yes(o.token)).error?.code).toBe("PROPOSAL_EXPIRED");
  });
});
