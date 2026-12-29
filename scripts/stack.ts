import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startPg, stopLeftover } from "./local-pg";

// `dev`: persistent local database, hot reload. `e2e`: fresh database, production build, local fixture sites.
const mode = process.argv[2] === "e2e" ? "e2e" : "dev";
const port = Number(process.env.PORT ?? (mode === "e2e" ? 3100 : 3000));
mkdirSync(".local", { recursive: true });
// Each e2e run gets its own folders, so one interrupted run can never block the next.
const dbDir = mode === "e2e" ? `.local/e2e-pg-${process.pid}` : ".local/pg", files = mode === "e2e" ? `.local/e2e-storage-${process.pid}` : ".local/storage";
const clear = (d: string) => { try { rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* still held by a dying process; the next run removes it */ } };
if (mode === "e2e") for (const d of globSync(".local/e2e-{pg,storage}*")) { stopLeftover(d); clear(d); }
const secretFile = ".local/token-secret";
if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString("hex"));
const pg = await startPg(dbDir, { persistent: true });
let fixtures: { map: string; stop(): Promise<void> } | undefined;
if (mode === "e2e" && existsSync("tests/fixtures/sites.ts")) fixtures = await (await import("../tests/fixtures/sites")).startFixtures();
const env: NodeJS.ProcessEnv = {
  ...process.env, APP_ENV: "local", APP_URL: `http://localhost:${port}`, PORT: String(port),
  TOKEN_HASH_SECRET: readFileSync(secretFile, "utf8"), DATABASE_URL: pg.web, WORKER_DATABASE_URL: pg.worker, ADMIN_DATABASE_URL: pg.admin,
  LOCAL_STORAGE_DIR: path.resolve(files), ...(fixtures ? { SCAN_FIXTURE_MAP: fixtures.map, SCANS_PER_HOUR_ANONYMOUS: "200", SCANS_PER_HOUR_USER: "200" } : {}),
};
writeFileSync(`.local/${mode}.json`, JSON.stringify({ admin: pg.admin, url: env.APP_URL }));
if (existsSync("scripts/seed-dev.ts")) await (await import("./seed-dev")).seedDev(pg.admin);
// WORKER_ENABLED=false copies the hosted setup: no worker process, and the web app scans by itself.
const solo = process.env.WORKER_ENABLED === "false"; if (solo) delete env.WORKER_DATABASE_URL;
const children: ChildProcess[] = [];
const run = (args: string[]) => { const c = spawn(process.execPath, args, { env, stdio: ["ignore", "inherit", "inherit", "ipc"] }); children.push(c); return c; };
run(["node_modules/next/dist/bin/next", mode === "e2e" ? "start" : "dev", "-p", String(port), "-H", "localhost"]);
const worker = solo ? null : run(["--import", "tsx", "worker/main.ts"]);
console.log(`\nNST toolkit (${mode}): ${env.APP_URL}\n`);
let closing = false;
async function close(code = 0) {
  if (closing) return; closing = true;
  if (worker) { if (worker.connected) worker.send("stop"); await Promise.race([new Promise((r) => worker.once("exit", r)), new Promise((r) => setTimeout(r, 5000))]); }
  for (const c of children) c.kill();
  await fixtures?.stop(); await pg.stop(); if (mode === "e2e") { clear(dbDir); clear(files); } process.exit(code);
}
for (const c of children) c.on("exit", (code) => { if (!closing) { console.error("a process stopped, shutting down", code); void close(1); } });
process.on("message", (m) => { if (m === "stop") void close(); });
process.on("SIGINT", () => void close()); process.on("SIGTERM", () => void close());
