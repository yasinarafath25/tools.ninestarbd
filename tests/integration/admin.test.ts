import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LEAD_CONSENT_VERSION } from "@contracts";
import { GET as auditLog } from "@/app/api/v1/admin/audit/route";
import { POST as archive } from "@/app/api/v1/admin/config/[kind]/[id]/archive/route";
import { POST as publish } from "@/app/api/v1/admin/config/[kind]/[id]/publish/route";
import { DELETE as delConfig, PATCH as patchConfig } from "@/app/api/v1/admin/config/[kind]/[id]/route";
import { GET as listConfig, POST as addConfig } from "@/app/api/v1/admin/config/[kind]/route";
import { GET as fxList, POST as fxAdd } from "@/app/api/v1/admin/fx/route";
import { GET as jobs } from "@/app/api/v1/admin/jobs/route";
import { POST as addNote, GET as notes } from "@/app/api/v1/admin/leads/[id]/notes/route";
import { GET as leadReport } from "@/app/api/v1/admin/leads/[id]/report/route";
import { PATCH as patchLead } from "@/app/api/v1/admin/leads/[id]/route";
import { GET as exportLeads } from "@/app/api/v1/admin/leads/export/route";
import { GET as leads } from "@/app/api/v1/admin/leads/route";
import { GET as metrics } from "@/app/api/v1/admin/metrics/route";
import { GET as staffList } from "@/app/api/v1/admin/staff/route";
import { POST as estimate } from "@/app/api/v1/estimates/route";
import { POST as addLead } from "@/app/api/v1/leads/route";
import { GET as getReport } from "@/app/api/v1/reports/[id]/route";
import { DEFAULT_RATE_CARD } from "@/features/cost-calculator/default-rates";
import { closePool } from "@/lib/db";
import { csvCell } from "@/server/leads";
import { seedDev } from "../../scripts/seed-dev";
import { call, newUser } from "./helpers";

const db = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL }); type U = Awaited<ReturnType<typeof newUser>>; let admin: U, support: U, user: U;
beforeAll(async () => { await db.connect(); await seedDev(process.env.ADMIN_DATABASE_URL!); admin = await newUser(); support = await newUser(); user = await newUser(); await db.query("insert into staff_members (user_id, role) values ($1,'admin'),($2,'support')", [admin.id, support.id]); });
beforeEach(() => db.query("delete from rate_limits").then(() => undefined)); afterAll(async () => { await closePool(); await db.end(); });
const lead = { name: "Salma", email: "salma@example.test", business: "Shop", message: "Hello", consent: true, consentVersion: LEAD_CONSENT_VERSION };
const make = async (o: object = {}, c: object = {}) => (await call<{ id: string }>(addLead, { body: { ...lead, ...o }, ...c })).data.id;
const as = (u: U, o: object = {}) => ({ cookie: u.cookie, ...o }), est = { projectType: "website", features: [], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "custom", complexity: "standard", maintenance: "none", currency: "USD", locale: "en" };
type Cfg = { id: string; status: string; version: string; updatedAt: string; config: typeof DEFAULT_RATE_CARD; ownerApprovedAt: string | null };

describe("leads (S07)", () => {
  it("needs explicit consent, valid contact details and access to any attached report", async () => {
    for (const o of [{ consent: false }, { consent: undefined }, { consentVersion: "old" }, { email: "nope" }, { name: "" }, { status: "WON" }]) expect((await call(addLead, { body: { ...lead, ...o } })).status, JSON.stringify(o)).toBe(400); expect((await db.query("select 1 from leads")).rowCount).toBe(0);
    const r = (await call<{ id: string; accessToken: string }>(estimate, { body: est })).data; expect((await call(addLead, { body: { ...lead, reportId: r.id } })).status).toBe(404); expect(await make({ reportId: r.id }, { token: r.accessToken })).toBeTruthy(); expect((await call(getReport, { params: { id: r.id }, token: r.accessToken })).status).toBe(200);
  });
  it("throttles repeated submissions", async () => { for (let i = 0; i < 10; i++) await make(); expect((await call(addLead, { body: lead })).status).toBe(429); });
});
describe("staff permissions (S08)", () => {
  it("keeps every admin route closed to visitors and customers", async () => {
    const id = await make(); for (const fn of [leads, exportLeads, metrics, jobs, staffList, auditLog, fxList]) { expect((await call(fn)).status).toBe(401); expect((await call(fn, as(user))).status).toBe(403); }
    for (const [fn, p] of [[listConfig, { kind: "rate-cards" }], [notes, { id }], [leadReport, { id }]] as const) expect((await call(fn, as(user, { params: p }))).status).toBe(403);
    expect((await call(patchLead, as(user, { method: "PATCH", params: { id }, body: { status: "WON" } }))).status).toBe(403);
    for (const fn of [exportLeads, metrics, staffList, auditLog, fxList]) expect((await call(fn, as(support))).status).toBe(403); expect((await call(listConfig, as(support, { params: { kind: "rate-cards" } }))).status).toBe(403); expect((await call(jobs, as(support))).status).toBe(200);
  });
  it("lets support work unassigned and own leads only", async () => {
    const id = await make(), p = { params: { id } }, patch = (u: U, body: object) => call<{ status: string }>(patchLead, as(u, { ...p, method: "PATCH", body }));
    expect((await patch(support, { status: "CONTACTED", assignedTo: support.id })).data.status).toBe("CONTACTED"); expect((await call(addNote, as(support, { ...p, body: { note: "Called" } }))).status).toBe(201); expect((await call<{ items: unknown[] }>(notes, as(admin, p))).data.items).toHaveLength(1);
    expect((await patch(admin, { assignedTo: admin.id })).status).toBe(200); expect((await patch(support, { status: "LOST" })).status).toBe(404); expect((await call(notes, as(support, p))).status).toBe(404); expect((await call(addNote, as(support, { ...p, body: { note: "x" } }))).status).toBe(404); expect((await patch(admin, { assignedTo: user.id })).status).toBe(400); expect((await patch(admin, { status: "MAYBE" })).status).toBe(400);
  });
  it("opens a customer's report only when they attached it, and records that", async () => {
    const r = (await call<{ id: string }>(estimate, as(user, { body: est }))).data; expect((await call(getReport, as(admin, { params: { id: r.id } }))).status).toBe(404); const none = await make(), withIt = await make({ reportId: r.id }, { cookie: user.cookie });
    expect((await call(leadReport, as(admin, { params: { id: none } }))).status).toBe(404); expect((await call<{ kind: string }>(leadReport, as(admin, { params: { id: withIt } }))).data.kind).toBe("estimate"); expect((await db.query("select 1 from audit_events where action='lead.report_opened' and target_id=$1", [withIt])).rowCount).toBe(1);
  });
  it("exports safely for spreadsheets and audits without personal data", async () => {
    await make({ name: "=HYPERLINK(1)", message: 'a "b"\n+1' }); const csv = await (await call(exportLeads, as(admin))).res.text(); expect(csv).toContain(`"'=HYPERLINK(1)"`); expect(csv).toContain('"a ""b""\n+1"'); expect(csvCell("-1")).toBe(`"'-1"`); expect(csvCell(null)).toBe('""');
    const log = (await db.query("select action, metadata_redacted from audit_events")).rows; expect(log.some((x) => x.action === "lead.exported")).toBe(true); expect(JSON.stringify(log)).not.toMatch(/salma|HYPERLINK/i);
  });
  it("removes access at once when a staff member is deactivated", async () => { const s = await newUser(); await db.query("insert into staff_members (user_id, role) values ($1,'admin')", [s.id]); expect((await call(leads, as(s))).status).toBe(200); await db.query("update staff_members set active=false where user_id=$1", [s.id]); expect((await call(leads, as(s))).status).toBe(403); });
});
describe("configuration", () => {
  const p = (id: string, kind = "rate-cards") => ({ params: { kind, id } }), list = async (kind = "rate-cards") => (await call<{ items: Cfg[] }>(listConfig, as(admin, { params: { kind } }))).data.items;
  it("drafts, edits, publishes and freezes a rate card; estimates follow", async () => {
    const bad = await call(addConfig, as(admin, { params: { kind: "rate-cards" }, body: { version: "bad", config: { ...DEFAULT_RATE_CARD, weeklyCapacityHours: 0 } } })); expect(bad.status).toBe(400); expect(bad.error?.fieldErrors).toHaveProperty("weeklyCapacityHours");
    const d = (await call<Cfg>(addConfig, as(admin, { params: { kind: "rate-cards" }, body: { version: "v2", config: DEFAULT_RATE_CARD } }))).data; expect((await call(addConfig, as(admin, { params: { kind: "rate-cards" }, body: { version: "v2", config: DEFAULT_RATE_CARD } }))).error?.fieldErrors).toEqual({ version: "taken" });
    const e = (await call<Cfg>(patchConfig, as(admin, { ...p(d.id), method: "PATCH", body: { config: { ...DEFAULT_RATE_CARD, hourlyRateMinor: { low: 100, high: 100 } }, expectedUpdatedAt: d.updatedAt } }))).data; expect((await call(publish, as(admin, { ...p(d.id), body: { expectedUpdatedAt: "2020-01-01T00:00:00.000Z" } }))).error?.code).toBe("STALE_VERSION");
    expect((await call<Cfg>(publish, as(admin, { ...p(d.id), body: { expectedUpdatedAt: e.updatedAt, ownerApproved: true } }))).data).toMatchObject({ status: "published", ownerApprovedAt: expect.any(String) }); expect((await list()).filter((x) => x.status === "published")).toHaveLength(1);
    expect((await call(patchConfig, as(admin, { ...p(d.id), method: "PATCH", body: { config: DEFAULT_RATE_CARD, expectedUpdatedAt: e.updatedAt } }))).error?.code).toBe("CONFLICT"); expect((await call(delConfig, as(admin, { ...p(d.id), method: "DELETE", body: {} }))).status).toBe(404);
    const r = (await call<{ id: string; accessToken: string }>(estimate, { body: est })).data; expect((await call<{ result: { rateCard: object } }>(getReport, { params: { id: r.id }, token: r.accessToken })).data.result.rateCard).toMatchObject({ version: "v2", ownerApproved: true });
    await call(archive, as(admin, { ...p(d.id), body: {} })); expect((await call(estimate, { body: est })).error?.code).toBe("RATES_UNAVAILABLE");
  });
  it("validates rules and templates, and keeps several templates published", async () => {
    expect(await list("templates")).toHaveLength(2); for (const kind of ["business-rules", "templates"]) expect((await call(addConfig, as(admin, { params: { kind }, body: { version: "x", config: {} } }))).status).toBe(400); expect((await call(listConfig, as(admin, { params: { kind: "secrets" } }))).status).toBe(404);
    const d = (await call<Cfg>(addConfig, as(admin, { params: { kind: "templates" }, body: { version: "t3", config: (await list("templates"))[0]!.config } }))).data; await call(publish, as(admin, { ...p(d.id, "templates"), body: { expectedUpdatedAt: d.updatedAt } })); expect((await list("templates")).filter((x) => x.status === "published")).toHaveLength(3);
  });
  it("adds dated exchange rates and refuses bad ones", async () => { const fx = { base: "USD", quote: "BDT", rate: "123.45", effectiveAt: new Date().toISOString(), sourceLabel: "Bank" }; expect((await call(fxAdd, as(admin, { body: fx }))).status).toBe(201); for (const o of [{ rate: "0" }, { rate: "-1" }, { rate: "1e3" }, { quote: "USD" }, { sourceLabel: "" }]) expect((await call(fxAdd, as(admin, { body: { ...fx, ...o } }))).status, JSON.stringify(o)).toBe(400); });
});
it("aggregates usage without personal data", async () => { const r = await call(metrics, as(admin)), j = await call(jobs, as(admin)); expect(r.status).toBe(200); expect(JSON.stringify([r.data, j.data])).not.toMatch(/@|salma/i); });
