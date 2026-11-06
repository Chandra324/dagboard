// How the multi-user edition's paid tiers are offered: one table,
// offers/offers.json, that the single-user app's Pro & Enterprise page reads. It's apart from
// plans/, whose copies the multi-user services embed, since they don't read it. A tier at `invite`
// starts by invitation only: the page asks for a request for an invite (account-interest.ts) and
// links no marketplace listing, even a live one. A tier at `open` is sold directly: the page links
// its live listings. Opening a tier is a change to this table, released as any change is, not a
// runtime switch.
import table from '../offers/offers.json' with { type: 'json' };
import { PLANS, type PlansTable } from './plans.ts';

/** How a tier is offered: by invitation only, or open to anyone. */
export const OFFER_KINDS = ['invite', 'open'] as const;
export type OfferKind = (typeof OFFER_KINDS)[number];

/** Each tier's offer, by its plan id in plans/plans.json. */
export type OffersTable = { offers: Record<string, OfferKind> };

/** The table in offers/offers.json. */
export const OFFERS: OffersTable = table as OffersTable;

/** How the tier of plan id `tier` is offered: `invite` for one the table doesn't name, so no tier opens by mistake. */
export function offerOf(tier: string, offers: OffersTable = OFFERS): OfferKind {
  return Object.hasOwn(offers.offers, tier) ? offers.offers[tier]! : 'invite';
}

/** What's wrong with a table, one line per problem: empty when the page can read it. */
export function offersProblems(offers: OffersTable, plans: PlansTable = PLANS): string[] {
  const problems: string[] = [];
  if (typeof offers?.offers !== 'object' || offers.offers === null || Array.isArray(offers.offers)) return ['the table has no offers'];
  for (const [tier, kind] of Object.entries(offers.offers)) {
    if (!plans.plans.some(({ id }) => id === tier)) problems.push(`${tier} isn't a plan`);
    else if (tier === plans.fallback) problems.push(`${tier} is the fallback plan, which isn't sold`);
    if (!OFFER_KINDS.includes(kind)) problems.push(`${tier}'s offer is ${String(kind)}, not invite or open`);
  }
  return problems;
}
