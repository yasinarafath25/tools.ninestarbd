import pg from "pg";
import { BUSINESS_RULES_VERSION, DEFAULT_BUSINESS_RULES } from "../src/features/business-audit/default-rules";

/** Inserts the default configuration as unpublished drafts. Safe to repeat. */
export async function seedDrafts(c: pg.Client) {
  await c.query("insert into rule_sets (kind, version, config_json) values ('business_rules',$1,$2) on conflict do nothing", [BUSINESS_RULES_VERSION, JSON.stringify(DEFAULT_BUSINESS_RULES)]);
}
/** Local development also publishes them, so the tools work. Nothing here counts as owner approval. */
export async function seedDev(adminUrl: string) {
  const c = new pg.Client({ connectionString: adminUrl });
  await c.connect();
  try {
    await seedDrafts(c);
    await c.query("update rule_sets set status='published', published_at=now() where version=$1 and status='draft' and not exists (select 1 from rule_sets where kind='business_rules' and status='published')", [BUSINESS_RULES_VERSION]);
  } finally { await c.end(); }
}
