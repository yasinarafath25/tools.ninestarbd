import { execFileSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { createServer } from "node:net";
import EmbeddedPostgres from "embedded-postgres";
import { migrate } from "./migrate";

export const freePort = () => new Promise<number>((res, rej) => {
  const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); }).on("error", rej);
});
/** Stops a server that an interrupted run left on this data directory. */
export function stopLeftover(dir: string) {
  if (!existsSync(`${dir}/postmaster.pid`)) return;
  const ctl = globSync("node_modules/@embedded-postgres/*/native/bin/pg_ctl{,.exe}")[0];
  try { if (ctl) execFileSync(ctl, ["stop", "-D", dir, "-m", "fast", "-w", "-t", "20"], { stdio: "ignore" }); } catch { /* stale pid file: nothing is running */ }
}
/** Starts a real PostgreSQL server in `dir` and applies all migrations. */
export async function startPg(dir: string, opts: { persistent: boolean; port?: number }) {
  stopLeftover(dir);
  const port = opts.port ?? (await freePort());
  const server = new EmbeddedPostgres({
    databaseDir: dir, port, user: "postgres", password: "local-only", persistent: opts.persistent,
    initdbFlags: ["--encoding=UTF8", "--locale=C"], postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", "io_method=sync"],
    onLog: () => undefined, onError: (e) => { if (process.env.PG_DEBUG) console.error(e); },
  });
  if (!existsSync(`${dir}/PG_VERSION`)) await server.initialise();
  await server.start();
  const url = (user: string) => `postgres://${user}:local-only@127.0.0.1:${port}/postgres`;
  await migrate(url("postgres"), { shim: true });
  return { port, admin: url("postgres"), web: url("nst_web"), worker: url("nst_worker"), stop: () => server.stop() };
}
