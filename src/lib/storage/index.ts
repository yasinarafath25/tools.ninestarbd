import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

export interface Storage {
  put(key: string, data: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(keys: string[]): Promise<void>;
  list(): Promise<string[]>;
}
const KEY = /^[0-9a-f-]{36}\.pdf$/;
const check = (k: string) => { if (!KEY.test(k)) throw new Error("invalid storage key"); return k; };

export function localStorage(dir: string): Storage {
  const at = (k: string) => path.join(dir, check(k));
  return {
    async put(k, d) { await mkdir(dir, { recursive: true }); await writeFile(at(k), d, { flag: "wx" }); },
    async get(k) { return readFile(at(k)).catch((e) => { if (e.code === "ENOENT") return null; throw e; }); },
    async remove(ks) { await Promise.all(ks.map((k) => rm(at(k), { force: true }))); },
    async list() { return (await readdir(dir).catch(() => [])).filter((f) => KEY.test(f)); },
  };
}
export function supabaseStorage(cfg: { url: string; secretKey: string; bucket: string }, fetcher: typeof fetch = fetch): Storage {
  const headers = { apikey: cfg.secretKey, authorization: `Bearer ${cfg.secretKey}` };
  const root = `${cfg.url}/storage/v1/object`;
  const must = (r: Response) => { if (!r.ok) throw new Error(`storage responded ${r.status}`); return r; };
  const opts = () => ({ signal: AbortSignal.timeout(15_000) });
  return {
    async put(k, d) { must(await fetcher(`${root}/${cfg.bucket}/${check(k)}`, { ...opts(), method: "POST", headers: { ...headers, "content-type": "application/pdf" }, body: d as BodyInit })); },
    async get(k) { const r = await fetcher(`${root}/authenticated/${cfg.bucket}/${check(k)}`, { ...opts(), headers }); return r.status === 404 || r.status === 400 ? null : new Uint8Array(await must(r).arrayBuffer()); },
    async remove(ks) { if (ks.length) must(await fetcher(`${root}/${cfg.bucket}`, { ...opts(), method: "DELETE", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ prefixes: ks.map(check) }) })); },
    async list() {
      const out: string[] = [];
      for (let offset = 0; ; offset += 1000) {
        const page = (await must(await fetcher(`${root}/list/${cfg.bucket}`, { ...opts(), method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ prefix: "", limit: 1000, offset }) })).json()) as { name: string }[];
        out.push(...page.map((o) => o.name).filter((n) => KEY.test(n)));
        if (page.length < 1000) return out;
      }
    },
  };
}
let s: Storage | undefined;
export const storage = () => {
  const e = env();
  return (s ??= e.SUPABASE_URL ? supabaseStorage({ url: e.SUPABASE_URL, secretKey: e.SUPABASE_SECRET_KEY!, bucket: e.STORAGE_BUCKET }) : localStorage(path.resolve(e.LOCAL_STORAGE_DIR)));
};
