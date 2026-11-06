import { describe, expect, it } from 'vitest';
import { PLANS } from '../src/plans.ts';
import { RATES, microcredits, ratesProblems, type RateCard } from '../src/rates.ts';

const modelOf = (id: string) => {
  const model = RATES.models.find((m) => m.id === id);
  if (model === undefined) throw new Error(`no model ${id}`);
  return model;
};

/** A small card with one model, in every plan that gives managed credits. */
const card = (): RateCard => ({
  models: [
    {
      id: 'fast',
      title: 'Fast',
      provider: 'vertex',
      model: 'fast-1',
      credits_per_million: { input: 195, cache_read: 10, cache_write: 195, output: 975 },
      plans: ['plus', 'max', 'pro', 'enterprise'],
    },
  ],
});

describe('the rate card', () => {
  it('loads as the backend loads it', () => {
    expect(ratesProblems(RATES, PLANS)).toEqual([]);
  });

  it("offers every model in the bundles, Plus and Max", () => {
    for (const model of RATES.models) expect(model.plans, model.id).toEqual(expect.arrayContaining(['plus', 'max']));
  });

  // The backend's contracts tests check the same rates
  it('gives each model its rates in whole credits per million tokens', () => {
    expect(modelOf('claude-sonnet-5-5').credits_per_million).toEqual({ input: 195, cache_read: 10, cache_write: 244, output: 975 });
    expect(modelOf('gemini-3-flash').credits_per_million).toEqual({ input: 49, cache_read: 5, cache_write: 49, output: 293 });
    expect(modelOf('gpt-5.5').credits_per_million).toEqual({ input: 488, cache_read: 49, cache_write: 488, output: 2925 });
  });

  it('has no prices or markup, only the rates', () => {
    for (const model of RATES.models) {
      expect(Object.keys(model)).toEqual(['id', 'title', 'provider', 'model', 'credits_per_million', 'plans']);
    }
    expect(Object.keys(RATES)).toEqual(['models']);
  });
});

describe('microcredits', () => {
  it("charges each kind's tokens at its rate, in millionths of a credit", () => {
    const rates = { input: 195, cache_read: 10, cache_write: 244, output: 975 };
    expect(microcredits(rates, { input: 1_000, cache_read: 20_000, output: 500 })).toBe(195_000 + 200_000 + 487_500);
    expect(microcredits(rates, {})).toBe(0);
  });
});

describe('ratesProblems', () => {
  it('passes a card whose models have rates and are in plans', () => {
    expect(ratesProblems(card(), PLANS)).toEqual([]);
  });

  it('names a model listed twice, a provider that is none, and a missing or broken rate', () => {
    const c = card();
    const rates = { input: 1, cache_read: -1, output: 2.5 } as RateCard['models'][number]['credits_per_million'];
    c.models.push({ ...c.models[0]!, provider: 'acme' as 'vertex', credits_per_million: rates });
    expect(ratesProblems(c, PLANS)).toEqual([
      'the model fast is listed twice',
      "the model fast has the provider acme, which isn't one",
      'the model fast has no cache_read rate in whole credits, 0 or more',
      'the model fast has no cache_write rate in whole credits, 0 or more',
      'the model fast has no output rate in whole credits, 0 or more',
    ]);
  });

  it("names a model in no plan, in one that isn't a plan, or in one twice", () => {
    const c = card();
    c.models[0]!.plans = ['plus', 'max', 'pro', 'teams', 'enterprise', 'pro'];
    expect(ratesProblems(c, PLANS)).toEqual(["the model fast is in teams, which isn't a plan", 'the model fast is in pro twice']);
    c.models[0]!.plans = [];
    expect(ratesProblems(c, PLANS)).toContain('the model fast is in no plan');
  });

  it('names a plan with credits but no model', () => {
    const c = card();
    c.models[0]!.plans = ['plus', 'pro'];
    expect(ratesProblems(c, PLANS)).toEqual([
      'the plan max gives managed credits but offers no model',
      'the plan enterprise gives managed credits but offers no model',
    ]);
  });
});
