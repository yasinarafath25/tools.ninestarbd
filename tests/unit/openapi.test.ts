import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { OPERATIONS, openApi } from "@/server/openapi";

it("documents every route file with its method, access level, body and idempotency", () => {
  const found: Record<string, string> = {};
  for (const f of globSync("src/app/api/v1/**/route.ts")) {
    const path = "/" + f.replaceAll("\\", "/").replace(/^src\/app\/api\/v1\//, "").replace(/\/route\.ts$/, "").replace(/\[(\w+)\]/g, "{$1}"), src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/export const (GET|POST|PATCH|DELETE) = route\(\{([^\n]*)/g)) found[`${m[1]} ${path}`] = [/auth: "(\w+)"/.exec(m[2]!)![1], / body:/.test(m[2]!), /idempotent: true/.test(m[2]!)].join();
  }
  const documented = Object.fromEntries(Object.entries(OPERATIONS).flatMap(([p, ops]) => Object.entries(ops).map(([m, o]) => [`${m.toUpperCase()} ${p}`, [o.auth, !!o.body, !!o.idempotent].join()])));
  expect(documented).toEqual(found); expect(Object.keys(found).length).toBeGreaterThan(50);
});
it("the committed file matches the contracts", () => { expect(JSON.parse(readFileSync("docs/openapi.json", "utf8"))).toEqual(JSON.parse(JSON.stringify(openApi()))); });
