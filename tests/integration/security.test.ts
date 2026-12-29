import pg from "pg";
import { afterAll, expect, it, vi } from "vitest";
import { emptyContent } from "@/features/proposal/totals";
import { POST as signIn } from "@/app/api/v1/auth/sign-in/route";
import { POST as client } from "@/app/api/v1/clients/route";
import { POST as patch } from "@/app/api/v1/proposals/route";
import { GET as shared } from "@/app/api/v1/shared/[token]/route";
import { closePool } from "@/lib/db";
import { call, newUser } from "./helpers";
afterAll(() => closePool());

it("logs neither tokens nor personal data nor passwords", async () => {
  const out: string[] = [], spy = vi.spyOn(process.stdout, "write").mockImplementation((s) => { out.push(String(s)); return true; }), token = "T".repeat(43), u = await newUser();
  await call(shared, { params: { token }, path: `/api/v1/shared/${token}` }); await call(signIn, { body: { email: "private@example.test", password: "hunter2hunter2" }, path: "/api/v1/auth/sign-in" }); await call(client, { cookie: u.cookie, body: { name: "Private Person", email: "p@example.test" }, path: "/api/v1/clients" }); spy.mockRestore();
  const text = out.join(""); expect(text).toContain("/shared/:token"); expect(text).not.toMatch(/TTTT|private@|hunter2|Private Person|p@example/); expect(text).not.toContain(u.cookie.split("=")[1]);
});
it("treats SQL and markup in input as plain text", async () => {
  const u = await newUser(), evil = `'); drop table clients; -- <img src=x onerror=alert(1)>`, c = await call<{ id: string; name: string }>(client, { cookie: u.cookie, body: { name: evil } }); expect(c.data.name).toBe(evil);
  expect((await call(patch, { cookie: u.cookie, body: { clientId: c.data.id, title: evil, currency: "USD" } })).status).toBe(201); expect(emptyContent().scope).toEqual([]);
});
it("answers errors without internals and never caches private data", async () => { const u = await newUser(), r = await call(client, { cookie: u.cookie, body: { name: "\u0000" } }); expect(r.status).toBe(400); expect(JSON.stringify(r.error)).not.toMatch(/pg|sql|stack|node_modules|invalid byte/i); expect(r.res.headers.get("cache-control")).toBe("no-store"); });
it("limits how fast one account can write", async () => {
  const u = await newUser(), db = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL }); await db.connect();
  await call(client, { cookie: u.cookie, body: { name: "a" } }); await db.query("update rate_limits set used=600 where bucket=$1", [`write:${u.id}`]); await db.end(); expect((await call(client, { cookie: u.cookie, body: { name: "b" } })).status).toBe(429);
});
