import { randomBytes } from "node:crypto";
import pg from "pg";
import { inject } from "vitest";
import "../setup-env";
// Every test file gets its own copy of the migrated database, so files can run in parallel.
const base = inject("pg"), name = `t_${randomBytes(6).toString("hex")}`;
const c = new pg.Client({ connectionString: base.admin });
await c.connect();
await c.query("select pg_advisory_lock(1)");
await c.query(`create database ${name} template postgres_migrated`);
await c.end();
const at = (u: string) => u.replace(/\/[^/]+$/, `/${name}`);
Object.assign(process.env, { ADMIN_DATABASE_URL: at(base.admin), DATABASE_URL: at(base.web), WORKER_DATABASE_URL: at(base.worker), LOCAL_STORAGE_DIR: `.local/test-storage/${name}` });
