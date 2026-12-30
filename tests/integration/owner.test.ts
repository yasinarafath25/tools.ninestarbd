import { createServer } from "node:http";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LEAD_CONSENT_VERSION } from "@contracts";
import { GET as auditLog } from "@/app/api/v1/admin/audit/route";
import { POST as publish } from "@/app/api/v1/admin/config/[kind]/[id]/publish/route";
import { GET as listConfig } from "@/app/api/v1/admin/config/[kind]/route";
import { POST as addNote } from "@/app/api/v1/admin/leads/[id]/notes/route";
import { PATCH as patchLead } from "@/app/api/v1/admin/leads/[id]/route";
import { GET as leads } from "@/app/api/v1/admin/leads/route";
import { GET as metrics } from "@/app/api/v1/admin/metrics/route";
import { GET as getSettings, PATCH as patchSettings } from "@/app/api/v1/admin/settings/route";
import { POST as audits } from "@/app/api/v1/audits/route";
import { GET as clients } from "@/app/api/v1/clients/route";
import { POST as estimate } from "@/app/api/v1/estimates/route";
import { POST as addLead } from "@/app/api/v1/leads/route";
import { GET as me } from "@/app/api/v1/me/route";
import { GET as reports } from "@/app/api/v1/reports/route";
import { closePool } from "@/lib/db";
import { env } from "@/lib/env";
import { seal, unseal } from "@/lib/security/secrets";
import { forgetSettings, settings, toolState } from "@/lib/settings";
import { forgetOwners } from "@/server/owner";
import { keyWorks, saveSettings } from "@/server/settings";
import { seedDrafts } from "../../scripts/seed-dev";
import { call, newUser } from "./helpers";

// Stands in for the company website's API. It answers as the real /api/v1/auth/me does.
const ADMIN = "aaa.admin.sig", STUDENT = "aaa.student.sig"; let asked = 0, down = false;
const main = createServer((q, r) => { asked++; const t = q.headers.authorization?.slice(7), role = t === ADMIN ? "admin" : t === STUDENT ? "student" : null; if (down) { r.writeHead(500).end(); return; } r.writeHead(role ? 200 : 401, { "content-type": "application/json" }).end(JSON.stringify(role ? { success: true, user: { id: "1", role } } : { success: false })); });
const db = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL }), KEY = "AIza-test-key-0000000000000001";
beforeAll(async () => { await db.connect(); await seedDrafts(db); await new Promise<void>((r) => main.listen(0, "127.0.0.1", r)); env().MAIN_API_URL = `http://127.0.0.1:${(main.address() as { port: number }).port}`; });
beforeEach(async () => { forgetOwners(); forgetSettings(); down = false; await db.query("delete from rate_limits; delete from app_settings"); }); afterAll(async () => { main.close(); await closePool(); await db.end(); });
const as = (token: string, o: object = {}) => ({ bearer: token, ...o });

describe("the company website's admin", () => {
  it("runs every staff area with one login, and nobody else does", async () => {
    for (const t of [STUDENT, "aaa.unknown.sig", "nonsense", ""]) { expect((await call(leads, as(t))).status, t).toBe(401); expect((await call(patchSettings, as(t, { method: "PATCH", body: { scansAnonymous: 5 } }))).status, t).toBe(401); }
    expect((await call<{ role: string }>(me, as(ADMIN))).data.role).toBe("admin"); expect((await call(metrics, as(ADMIN))).status).toBe(200);
    const id = (await call<{ id: string }>(addLead, { body: { name: "Rina", email: "r@example.test", consent: true, consentVersion: LEAD_CONSENT_VERSION } })).data.id; expect((await call<{ items: unknown[] }>(leads, as(ADMIN))).data.items).toHaveLength(1);
    expect((await call<{ status: string }>(patchLead, as(ADMIN, { method: "PATCH", params: { id }, body: { status: "QUALIFIED" } }))).data.status).toBe("QUALIFIED"); expect((await call(addNote, as(ADMIN, { params: { id }, body: { note: "n" } }))).status).toBe(201);
    const card = (await call<{ items: { id: string; updatedAt: string }[] }>(listConfig, as(ADMIN, { params: { kind: "rate-cards" } }))).data.items[0]!; expect((await call(publish, as(ADMIN, { params: { kind: "rate-cards", id: card.id }, body: { expectedUpdatedAt: card.updatedAt, ownerApproved: true } }))).status).toBe(200);
    expect((await call<{ items: unknown[] }>(auditLog, as(ADMIN))).data.items.length).toBeGreaterThan(1); expect((await db.query("select actor_id, metadata_redacted->>'by' as by from audit_events limit 1")).rows[0]).toEqual({ actor_id: null, by: "owner" });
  });
  it("gives no way into customers' private pages", async () => { for (const fn of [reports, clients]) expect((await call(fn, as(ADMIN))).status).toBe(401); });
  it("asks the main site once a minute at most, and closes when that site does not answer", async () => { asked = 0; for (let i = 0; i < 5; i++) await call(metrics, as(ADMIN)); expect(asked).toBe(1); forgetOwners(); down = true; expect((await call(metrics, as(ADMIN))).status).toBe(401); });
  it("stops token guessing", async () => { await call(leads, as("aaa.x.sig")); await db.query("update rate_limits set used=1200 where bucket like 'owner:%'"); asked = 0; expect((await call(leads, as("aaa.y.sig"))).status).toBe(429); expect(asked).toBe(0); });
});
describe("controls", () => {
  const patch = (body: object) => call<{ scansAnonymous: number }>(patchSettings, as(ADMIN, { method: "PATCH", body }));
  it("changes limits at once and keeps what was not sent", async () => {
    expect((await patch({ scansAnonymous: 1 })).data.scansAnonymous).toBe(1); await patch({ announcement: { en: "Hi", bn: "হাই", ar: "" } }); expect(await settings()).toMatchObject({ scansAnonymous: 1, retentionLeadDays: 365, announcement: { bn: "হাই" } });
    // A field that an earlier version stored must not throw away the rest.
    await db.query("update app_settings set value_json = value_json || '{\"scansUser\":10}' where key='general'"); forgetSettings(); expect(await settings()).toMatchObject({ scansAnonymous: 1, announcement: { bn: "হাই" } });
    const scan = () => call(audits, { body: { url: "https://example.com", locale: "en" } }); expect((await scan()).status).toBe(202); expect((await scan()).status).toBe(429);
    for (const b of [{ scansAnonymous: 0 }, { scansAnonymous: 5000 }, { closedTools: ["x"] }, { closedTools: ["website", "website"] }, { pagespeedKey: "short" }, { other: 1 }]) expect((await patch(b)).status, JSON.stringify(b)).toBe(400);
  });
  it("closes and reopens a tool", async () => { const est = () => call(estimate, { body: { projectType: "website", features: [], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "custom", complexity: "standard", maintenance: "none", currency: "USD", locale: "en" } }); expect((await est()).status).toBe(201); await patch({ closedTools: ["calculator"] }); expect((await est()).error?.code).toBe("NOT_OPEN"); expect(await toolState("calculator")).toBe("closed"); await patch({ closedTools: [] }); expect((await est()).status).toBe(201); });
  it("stores a key encrypted, uses it instead of the hosting one, never returns it, and refuses one Google rejects", async () => {
    const yes = async () => true; await expect(saveSettings("owner", { pagespeedKey: KEY }, async () => false)).rejects.toMatchObject({ code: "VALIDATION" }); const v = await saveSettings("owner", { pagespeedKey: KEY }, yes); expect(v.pagespeed).toEqual({ source: "admin", ending: "0001" }); expect((await settings()).pagespeedKey).toBe(KEY);
    const everything = JSON.stringify([(await call(getSettings, as(ADMIN))).data, (await db.query("select * from app_settings")).rows, (await db.query("select * from audit_events")).rows]); expect(everything).not.toContain(KEY); expect(everything).toContain("pagespeedKey"); expect((await saveSettings("owner", { pagespeedKey: null }, yes)).pagespeed.source).toBeNull();
  });
  it("recognizes Google's answers", async () => { const say = (status: number, body: string) => keyWorks("k", async () => new Response(body, { status })); expect(await say(400, '{"reason":"required"}')).toBe(true); expect(await say(400, '{"reason":"API_KEY_INVALID"}')).toBe(false); expect(await say(403, "{}")).toBe(false); await expect(keyWorks("k", async () => { throw new Error("offline"); })).rejects.toMatchObject({ code: "UNAVAILABLE" }); });
  it("notices tampering, and works on a database without the new table", async () => { const s = seal("abc"); expect(unseal(s)).toBe("abc"); expect(unseal(s.slice(0, -2) + "xx")).toBeNull(); expect(unseal(null)).toBeNull(); await db.query("alter table app_settings rename to gone"); forgetSettings(); expect(await settings()).toMatchObject({ scansAnonymous: 10, closedTools: [] }); await db.query("alter table gone rename to app_settings"); });
  it("is out of reach for customers and support staff", async () => { const u = await newUser(); await db.query("insert into staff_members (user_id, role) values ($1,'support')", [u.id]); expect((await call(getSettings, { cookie: u.cookie })).status).toBe(403); await db.query("begin; set local role authenticated"); await expect(db.query("select * from app_settings")).rejects.toMatchObject({ code: "42501" }); await db.query("rollback"); });
});
