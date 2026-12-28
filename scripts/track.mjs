// Records task progress as evidence. Usage:
//   node scripts/track.mjs start 01.1
//   node scripts/track.mjs done 01.1 "evidence" "next action"
//   node scripts/track.mjs block 10.1 "cause" "safe next action"
//   node scripts/track.mjs test "command" <exitCode> "summary"
import { execSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".project");
const f = (n) => path.join(dir, n);
const now = new Date().toISOString();
const head = () => { try { return execSync("git rev-parse --short HEAD", { cwd: dir, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return null; } };
const [cmd, id, a, b] = process.argv.slice(2);
if (cmd === "test") {
  appendFileSync(f("TEST_RESULTS.md"), `| ${now} | \`${id}\` | ${a} | ${b} | ${head()} |\n`);
  process.exit(0);
}
const marks = { start: "~", done: "x", block: "!" };
if (!marks[cmd] || !/^\d\d\.\d$/.test(id ?? "")) throw new Error("bad arguments");
if (cmd !== "start" && !a) throw new Error("evidence or cause is required");
const tasks = readFileSync(f("TASKS.md"), "utf8");
const line = new RegExp(`^- \\[.\\] ${id.replace(".", "\\.")} `, "m");
if (!line.test(tasks)) throw new Error(`unknown task ${id}`);
writeFileSync(f("TASKS.md"), tasks.replace(line, `- [${marks[cmd]}] ${id} `));
const s = JSON.parse(readFileSync(f("PROJECT_STATE.json"), "utf8"));
s.phase = Number(id.slice(0, 2)); s.task = id; s.updatedAt = now;
s.status = { start: "in_progress", done: "done", block: "blocked" }[cmd];
s.completed ??= [];
s.blocked = s.blocked.filter((x) => x.task !== id);
if (cmd === "done") { if (!s.completed.includes(id)) s.completed.push(id); s.lastVerifiedCommit = head(); }
if (cmd === "block") s.blocked.push({ task: id, cause: a });
if (b) s.nextAction = b;
writeFileSync(f("PROJECT_STATE.json"), JSON.stringify(s, null, 2) + "\n");
if (cmd !== "start") appendFileSync(f("PROGRESS.md"), `- ${now} **${id} ${s.status}** (HEAD ${head()}): ${a}\n`);
