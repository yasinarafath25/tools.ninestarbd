// Fails when a tracked or staged file looks like it holds a credential. Prints locations, never values.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
const rules = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bsb_secret_[\w-]{20,}/, /\bAIza[\w-]{35}\b/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_\w{36,}/, /\beyJ[\w-]{20,}\.[\w-]{20,}\.[\w-]{20,}/, /\bsk-[\w-]{32,}/, /rediss?:\/\/[^\s:@/]*:[^\s@/]{8,}@/, /postgres(?:ql)?:\/\/[^\s:@/]+:(?!local-only)[^\s@/$]{8,}@/];
const files = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf8" }).split("\n").filter((f) => f && !/\.(woff2|png|ico)$|package-lock\.json$/.test(f));
const hits = files.flatMap((f) => { let t; try { t = readFileSync(f, "utf8"); } catch { return []; } return t.split("\n").flatMap((l, i) => (rules.some((r) => r.test(l)) ? [`${f}:${i + 1}`] : [])); });
if (files.some((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example"))) hits.push("an .env file is tracked");
console.log(hits.length ? hits.join("\n") : `no secrets found in ${files.length} files`);
process.exit(hits.length ? 1 : 0);
