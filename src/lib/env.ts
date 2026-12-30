import { z } from "zod";

const optional = z.string().optional().transform((v) => v?.trim() || undefined);
const int = (d: number, min: number, max: number) => z.preprocess((v) => (v === "" || v === undefined ? d : v), z.coerce.number().int().min(min).max(max));
const Base = z.object({
  APP_ENV: z.enum(["local", "staging", "production"]),
  APP_URL: z.url().transform((u) => new URL(u).origin),
  PORTFOLIO_URL: optional,
  DATABASE_URL: optional, WORKER_DATABASE_URL: optional,
  TOKEN_HASH_SECRET: z.string().min(32),
  SUPABASE_URL: optional, SUPABASE_PUBLISHABLE_KEY: optional, SUPABASE_SECRET_KEY: optional,
  STORAGE_BUCKET: z.string().default("report-files"), LOCAL_STORAGE_DIR: z.string().default(".local/storage"),
  QUEUE_DRIVER: z.enum(["postgres", "bullmq"]).default("postgres"), REDIS_URL: optional,
  PAGESPEED_API_KEY: optional, CHROME_PATH: optional, TRUSTED_IP_HEADER: optional,
  SCANS_PER_HOUR_ANONYMOUS: int(3, 1, 10_000), SCANS_PER_HOUR_USER: int(10, 1, 10_000),
  /** `false` when the site runs without a worker: scans close and reports are printed by the visitor's browser. */
  WORKER_ENABLED: z.enum(["true", "false", ""]).default("true").transform((v) => v !== "false"),
  /** The company website: its API confirms its admins, its panel shows our admin pages. Production has built-in values. */
  MAIN_API_URL: optional, ADMIN_PANEL_URL: optional,
  DATABASE_CA_CERT: optional, CRON_SECRET: optional,
  SCAN_CONCURRENCY: int(2, 1, 16),
  RETENTION_LEAD_DAYS: int(365, 1, 3650), RETENTION_LOG_DAYS: int(30, 1, 3650),
  SCAN_FIXTURE_MAP: optional,
});
export type Env = z.infer<typeof Base>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = Base.superRefine((e, ctx) => {
    const need = (k: keyof Env) => { if (!e[k]) ctx.addIssue({ code: "custom", path: [k], message: `required when APP_ENV=${e.APP_ENV}` }); };
    if (e.APP_ENV !== "local") {
      (["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "TRUSTED_IP_HEADER", "DATABASE_CA_CERT"] as const).forEach(need);
      if (!e.WORKER_ENABLED) need("CRON_SECRET"); // otherwise nothing would delete expired data
      if (!e.APP_URL.startsWith("https://")) ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "must use https" });
      if (e.SCAN_FIXTURE_MAP) ctx.addIssue({ code: "custom", path: ["SCAN_FIXTURE_MAP"], message: "fixtures are allowed only locally" });
    }
    if (e.QUEUE_DRIVER === "bullmq") need("REDIS_URL");
  }).safeParse(source);
  if (!parsed.success) {
    // Names only: values may be secrets.
    throw new Error("Invalid environment: " + parsed.error.issues.map((i) => `${i.path.join(".")} (${i.message})`).join(", "));
  }
  return parsed.data;
}

let cached: Env | undefined;
export const env = (): Env => (cached ??= parseEnv(process.env));
