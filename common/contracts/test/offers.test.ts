import { describe, expect, it } from 'vitest';
import { INTEREST_TIERS } from '../src/account-interest.ts';
import { OFFERS, offerOf, offersProblems } from '../src/offers.ts';

describe('the offers', () => {
  it('load as the page reads them', () => {
    expect(offersProblems(OFFERS)).toEqual([]);
  });

  it('start Pro and Enterprise by invitation only', () => {
    expect(OFFERS.offers).toEqual({ pro: 'invite', enterprise: 'invite' });
    expect(INTEREST_TIERS.map((tier) => offerOf(tier))).toEqual(['invite', 'invite']);
  });

  it("give invite for a tier the table doesn't name, and the table's offer otherwise", () => {
    expect(offerOf('pro', { offers: { pro: 'open' } })).toBe('open');
    expect(offerOf('enterprise', { offers: { pro: 'open' } })).toBe('invite');
    expect(offerOf('toString', { offers: {} })).toBe('invite');
  });

  it('tell what is wrong with a table', () => {
    expect(offersProblems({ offers: { team: 'open', free: 'open', pro: 'maybe' as 'open' } })).toEqual([
      "team isn't a plan",
      "free is the fallback plan, which isn't sold",
      "pro's offer is maybe, not invite or open",
    ]);
    expect(offersProblems({} as never)).toEqual(['the table has no offers']);
  });
});
