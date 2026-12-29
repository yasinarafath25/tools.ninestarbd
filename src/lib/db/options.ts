import type { PoolConfig } from "pg";
/** Hosted databases must prove their identity with the project's own certificate authority. */
export function poolOptions(connectionString: string | undefined, ca: string | undefined): PoolConfig {
  if (!connectionString || !ca) return { connectionString };
  const u = new URL(connectionString); u.searchParams.delete("sslmode"); // it would override the settings below
  return { connectionString: u.toString(), ssl: { ca: ca.replaceAll("\\n", "\n"), rejectUnauthorized: true } };
}
/** Set per transaction: connection poolers do not accept it as a startup parameter. */
export const TIMEOUTS = "set local statement_timeout = '15s'; set local idle_in_transaction_session_timeout = '15s'";
