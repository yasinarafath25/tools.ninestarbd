import pg from "pg";
import { BUSINESS_RULES_VERSION, DEFAULT_BUSINESS_RULES } from "../src/features/business-audit/default-rules";
import { DEFAULT_TEMPLATES } from "../src/features/proposal/default-templates";
import { DEFAULT_RATE_CARD, DEFAULT_FX, RATE_CARD_CURRENCY, RATE_CARD_VERSION } from "../src/features/cost-calculator/default-rates";

/** Inserts the default configuration as unpublished drafts. Safe to repeat. */
export async function seedDrafts(c: pg.Client) {
  await c.query("insert into rule_sets (kind, version, config_json) values ('business_rules',$1,$2) on conflict do nothing", [BUSINESS_RULES_VERSION, JSON.stringify(DEFAULT_BUSINESS_RULES)]);
  await c.query("insert into rate_cards (version, base_currency, config_json) values ($1,$2,$3) on conflict do nothing", [RATE_CARD_VERSION, RATE_CARD_CURRENCY, JSON.stringify(DEFAULT_RATE_CARD)]);
  for (const t of DEFAULT_TEMPLATES) await c.query("insert into rule_sets (kind, version, config_json) values ('proposal_template',$1,$2) on conflict do nothing", [t.version, JSON.stringify(t.config)]);
}
/** Local development also publishes them, so the tools work. Nothing here counts as owner approval. */
export async function seedDev(adminUrl: string) {
  const c = new pg.Client({ connectionString: adminUrl });
  await c.connect();
  try {
    await seedDrafts(c);
    await c.query("update rule_sets set status='published', published_at=now() where version=$1 and status='draft' and not exists (select 1 from rule_sets where kind='business_rules' and status='published')", [BUSINESS_RULES_VERSION]);
    await c.query("update rate_cards set status='published', published_at=now() where version=$1 and status='draft' and not exists (select 1 from rate_cards where status='published')", [RATE_CARD_VERSION]);
    await c.query("update rule_sets set status='published', published_at=now() where kind='proposal_template' and status='draft' and version = any($1)", [DEFAULT_TEMPLATES.map((t) => t.version)]);
    for (const f of DEFAULT_FX) await c.query("insert into fx_rates (base, quote, decimal_rate, effective_at, source_label) select $1,$2,$3,$5,$4 where not exists (select 1 from fx_rates where base=$1 and quote=$2)", [f.base, f.quote, f.rate, f.source, f.effectiveAt]);
  } finally { await c.end(); }
}
