import { rmSync } from "node:fs";
import type { TestProject } from "vitest/node";
import { Client } from "pg";
import { startPg } from "../../scripts/local-pg";

declare module "vitest" { export interface ProvidedContext { pg: { admin: string; web: string; worker: string } } }
export default async function setup(project: TestProject) {
  const dir = `.local/test-pg-${process.pid}`;
  const pg = await startPg(dir, { persistent: false });
  const c = new Client({ connectionString: pg.admin.replace(/\/[^/]+$/, "/template1") });
  await c.connect(); await c.query("create database postgres_migrated template postgres"); await c.end();
  project.provide("pg", { admin: pg.admin, web: pg.web, worker: pg.worker });
  return async () => { await pg.stop(); for (const d of [dir, ".local/test-storage"]) rmSync(d, { recursive: true, force: true }); };
}
