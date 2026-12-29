import { env } from "@/lib/env";
/** Local test sites, host to port. `parseEnv` refuses this setting outside APP_ENV=local. */
export function fixtureMap(): Record<string, number> {
  const raw = env().SCAN_FIXTURE_MAP;
  if (!raw || env().APP_ENV !== "local") return {};
  return JSON.parse(raw) as Record<string, number>;
}
export const isFixtureHost = (host: string) => host.endsWith(".fixture.test") && host in fixtureMap();
