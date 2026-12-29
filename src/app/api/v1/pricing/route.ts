import { CURRENCIES } from "@contracts";
import { asService } from "@/lib/db";
import { ApiError } from "@/server/errors";
import { route } from "@/server/handler";
import { latestFx, publishedCard } from "@/server/pricing";

/** What the form needs: which features fit which project, and which currencies have a rate. */
export const GET = route({ auth: "none" }, () => asService(async (tx) => {
  const card = await publishedCard(tx);
  if (!card) throw new ApiError("RATES_UNAVAILABLE");
  const currencies = [];
  for (const c of CURRENCIES) if (c === card.baseCurrency || (await latestFx(tx, card.baseCurrency, c))) currencies.push(c);
  return { version: card.version, ownerApproved: card.ownerApproved, currencies, features: Object.fromEntries(Object.entries(card.config.features).map(([k, f]) => [k, { projectTypes: f!.projectTypes, requires: f!.requires ?? [] }])) };
}));
