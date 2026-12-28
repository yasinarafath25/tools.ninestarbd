import { spawn } from "node:child_process";

const HEALTH = "http://localhost:3100/api/health";
const healthy = () => fetch(HEALTH).then((r) => r.ok, () => false);
/** Starts the whole stack and stops it in order, so no database process is left behind on Windows. */
export default async function setup() {
  if (await healthy()) return;
  const stack = spawn(process.execPath, ["--import", "tsx", "scripts/stack.ts", "e2e"], { stdio: ["ignore", process.env.STACK_LOG ? "inherit" : "ignore", "inherit", "ipc"] });
  let exited = false; stack.once("exit", () => { exited = true; });
  for (let i = 0; !(await healthy()); i++) { if (exited || i > 120) { stack.kill(); throw new Error("the local stack did not start"); } await new Promise((r) => setTimeout(r, 500)); }
  return async () => { if (stack.connected) stack.send("stop"); await Promise.race([new Promise((r) => (exited ? r(0) : stack.once("exit", r))), new Promise((r) => setTimeout(r, 25_000))]); if (!exited) stack.kill(); };
}
