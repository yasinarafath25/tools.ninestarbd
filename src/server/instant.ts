import type { Tx } from "@/lib/db";
import { asService } from "@/lib/db";
import { anonymousToken, hashToken } from "@/lib/security/tokens";
import { consume, created, type Ctx, once } from "./handler";
import { insertReport } from "./reports";

/** Creates a report in the request itself, once per idempotency key. */
export async function instantReport(c: Ctx<unknown>, build: (tx: Tx) => Promise<Omit<Parameters<typeof insertReport>[2], "jobId">>) {
  const { scope, key, hash } = c.idempotency, token = c.user ? null : anonymousToken(scope, key, hash);
  const { id } = await asService((tx) => once(tx, c.idempotency, async () => {
    await consume(tx, `instant:${c.user?.id ?? c.ip}`, 60, 3600);
    return { id: await insertReport(tx, { ownerId: c.user?.id ?? null, anonHash: token && hashToken(token) }, await build(tx)) };
  }));
  return created({ id, accessToken: token });
}
