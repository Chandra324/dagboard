import { describe, expect, it } from 'vitest';
import { PLANS, plansProblems, type PlansTable } from '../src/plans.ts';

const planOf = (id: string) => PLANS.plans.find((plan) => plan.id === id);

/** A small table with one flag and one limit. */
const table = (): PlansTable => ({
  features: [
    { id: 'share', kind: 'flag', title: 'Share' },
    { id: 'seats', kind: 'limit', title: 'Seats' },
  ],
  plans: [
    { id: 'free', title: 'Free', features: [], limits: { seats: 1 } },
    { id: 'pro', title: 'Pro', features: ['share'], limits: { seats: null } },
  ],
  fallback: 'free',
});

describe('the plans table', () => {
  it('has no problems', () => {
    expect(plansProblems(PLANS)).toEqual([]);
  });

  it('has Free, the bundles Plus and Max, Pro and Enterprise, and falls back to Free', () => {
    expect(PLANS.plans.map((plan) => plan.id)).toEqual(['free', 'plus', 'max', 'pro', 'enterprise']);
    expect(PLANS.plans.map((plan) => plan.title)).toEqual(['Free', 'Plus', 'Max', 'Pro', 'Enterprise']);
    expect(PLANS.fallback).toBe('free');
  });

  // No free account storage and no free managed AI, and the bundles' defaults until Stripe's metadata says otherwise
  it("keeps nothing in Free's account, and gives Plus and Max their storage and monthly credits", () => {
    expect(planOf('free')?.limits).toEqual({ 'ai.tokens': 0, 'storage.bytes': 0 });
    expect(planOf('plus')?.limits).toEqual({ 'ai.tokens': 1200, 'storage.bytes': 2 ** 30 });
    expect(planOf('max')?.limits).toEqual({ 'ai.tokens': 2400, 'storage.bytes': 10 * 2 ** 30 });
  });

  it('gives no flags, and sets only the managed AI credits and the storage that the account service reads', () => {
    expect(PLANS.features).toEqual([
      { id: 'ai.tokens', kind: 'limit', title: 'Managed AI credits a month' },
      { id: 'storage.bytes', kind: 'limit', title: 'Storage, in bytes' },
    ]);
    for (const plan of PLANS.plans) expect(plan.features, plan.id).toEqual([]);
    expect(planOf('enterprise')?.limits).toEqual({ 'ai.tokens': null, 'storage.bytes': null });
  });

  // The bundles are one line and the team tiers another: Max gives managed AI that Pro doesn't
  it.each([
    ['the bundles', ['free', 'plus', 'max']],
    ['the team tiers', ['free', 'pro', 'enterprise']],
  ])('gives each plan of %s everything the plan before it gives', (_, ids) => {
    const line = ids.map((id) => planOf(id)!);
    for (const [i, plan] of line.entries()) {
      const before = line[i - 1];
      if (before === undefined) continue;
      for (const [id, limit] of Object.entries(before.limits)) {
        const own = plan.limits[id];
        expect(own === null || (limit !== null && own !== undefined && own >= limit), `${plan.id}'s ${id}`).toBe(true);
      }
    }
  });
});

describe('plansProblems', () => {
  it('passes a table whose plans name its features', () => {
    expect(plansProblems(table())).toEqual([]);
  });

  it('names a feature or plan listed twice', () => {
    const t = table();
    t.features.push({ id: 'share', kind: 'flag', title: 'Share again' });
    t.plans.push({ id: 'pro', title: 'Pro again', features: [], limits: { seats: 2 } });
    expect(plansProblems(t)).toEqual(['the feature share is listed twice', 'the plan pro is listed twice']);
  });

  it("names a plan's unknown features, limits it includes as flags, and repeats", () => {
    const t = table();
    t.plans[1]!.features = ['share', 'share', 'seats', 'export'];
    expect(plansProblems(t)).toEqual([
      "the plan pro includes seats, which isn't a flag",
      "the plan pro includes export, which isn't a feature",
      'the plan pro includes a feature twice',
    ]);
  });

  it("names a limit a plan leaves out or sets wrongly, and one that isn't a limit", () => {
    const t = table();
    t.plans[0]!.limits = { share: 1 };
    t.plans[1]!.limits = { seats: -1 };
    expect(plansProblems(t)).toEqual([
      "the plan free sets share, which isn't a limit",
      "the plan free doesn't set seats",
      'the plan pro sets seats to -1, not a whole number of 0 or more',
    ]);
    t.plans[1]!.limits = { seats: 1.5 };
    expect(plansProblems(t)).toContain('the plan pro sets seats to 1.5, not a whole number of 0 or more');
  });

  it('names a feature of another kind, and a fallback that is no plan', () => {
    const t = table();
    t.features[0] = { id: 'share', kind: 'switch' as 'flag', title: 'Share' };
    t.fallback = 'basic';
    expect(plansProblems(t)).toEqual([
      'the feature share is neither a flag nor a limit',
      "the plan pro includes share, which isn't a flag",
      "the fallback basic isn't a plan",
    ]);
  });
});
