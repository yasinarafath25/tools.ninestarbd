// Runs the independent checks side by side, then the browser tests against the fresh build.
import { spawn } from "node:child_process";
const run = (name, args) => new Promise((done) => {
  const t = Date.now(); let out = "";
  const c = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"] });
  c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d));
  c.on("exit", (code) => {
    console.log(`${code === 0 ? "ok  " : "FAIL"} ${name} (${((Date.now() - t) / 1000).toFixed(1)}s) ${out.split("\n").filter((l) => /^\s+(Tests|\d+ (passed|failed|flaky))/.test(l)).map((l) => l.trim()).join(", ")}`);
    if (code !== 0) console.log(out.split("\n").filter((l) => l.trim() && !/"level":"(info|warn)"|trace|Usage:|────/.test(l)).slice(-70).join("\n"));
    done(code === 0);
  });
});
const bin = { vitest: "node_modules/vitest/vitest.mjs", next: "node_modules/next/dist/bin/next", eslint: "node_modules/eslint/bin/eslint.js", tsc: "node_modules/typescript/bin/tsc", pw: "node_modules/@playwright/test/cli.js" };
const only = process.argv.slice(2);
const first = await Promise.all([run("lint", [bin.eslint, ".", "--max-warnings", "0"]), run("typecheck", [bin.tsc, "--noEmit"]), run("unit", [bin.vitest, "run", "--project", "unit"]), run("integration", [bin.vitest, "run", "--project", "integration"]), run("build", [bin.next, "build"])]);
const e2e = first[4] ? await run("e2e", [bin.pw, "test", ...only]) : false;
process.exit(first.every(Boolean) && e2e ? 0 : 1);
