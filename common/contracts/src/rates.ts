// The rate card of managed AI credits: the models each plan offers, and what a
// million of each kind of token costs in credits. The backend's ledger charges the same rates, and
// keeps the prices they're computed from. The backend embeds a copy of plans/rates.json, with the
// rates.
import table from '../plans/rates.json' with { type: 'json' };
import type { PlansTable } from './plans.ts';

/** The kinds of token a model call is charged for. */
export const TOKEN_KINDS = ['input', 'cache_read', 'cache_write', 'output'] as const;
export type TokenKind = (typeof TOKEN_KINDS)[number];

/** The providers that microQuant calls with its own accounts. */
export const PROVIDERS = ['vertex', 'openai'] as const;
export type Provider = (typeof PROVIDERS)[number];

/** A model's rates: whole credits per million tokens of each kind. */
export type TokenRates = Record<TokenKind, number>;

/**
 * A model that managed plans offer: its id, which users pick, the provider and the provider's own
 * id for it, its rates, and the plans that include it.
 */
export type RatedModel = {
  id: string;
  title: string;
  provider: Provider;
  model: string;
  credits_per_million: TokenRates;
  plans: string[];
};

/** The rate card: the models. */
export type RateCard = { models: RatedModel[] };

/** The card in plans/rates.json. */
export const RATES: RateCard = table as RateCard;

/** The tokens of one model call, by kind. */
export type TokenUsage = Partial<Record<TokenKind, number>>;

/**
 * What a call costs in millionths of a credit: each kind's tokens times its rate. The ledger keeps
 * millionths, so that a short call isn't rounded up to a whole credit.
 */
export function microcredits(rates: TokenRates, usage: TokenUsage): number {
  return TOKEN_KINDS.reduce((sum, kind) => sum + (usage[kind] ?? 0) * rates[kind], 0);
}

const isRate = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;

/** What's wrong with a card, one line per problem: empty when the backend would load it with plans. */
export function ratesProblems(rates: RateCard, plans: PlansTable): string[] {
  const problems: string[] = [];
  const planIds = plans.plans.map((plan) => plan.id);
  const ids = new Set<string>();
  for (const model of rates.models) {
    if (ids.has(model.id)) problems.push(`the model ${model.id} is listed twice`);
    ids.add(model.id);
    if (!model.id || !model.title || !model.model) problems.push(`the model ${model.id} has no id, title or provider's id`);
    if (!PROVIDERS.includes(model.provider)) problems.push(`the model ${model.id} has the provider ${model.provider}, which isn't one`);
    const given = (model.credits_per_million ?? {}) as Partial<TokenRates>;
    for (const kind of TOKEN_KINDS) {
      if (!isRate(given[kind])) problems.push(`the model ${model.id} has no ${kind} rate in whole credits, 0 or more`);
    }
    if (model.plans.length === 0) problems.push(`the model ${model.id} is in no plan`);
    for (const [i, plan] of model.plans.entries()) {
      if (!planIds.includes(plan)) problems.push(`the model ${model.id} is in ${plan}, which isn't a plan`);
      if (model.plans.indexOf(plan) !== i) problems.push(`the model ${model.id} is in ${plan} twice`);
    }
  }
  for (const plan of plans.plans) {
    const allowance = plan.limits['ai.tokens'];
    if (allowance !== 0 && !rates.models.some((model) => model.plans.includes(plan.id))) {
      problems.push(`the plan ${plan.id} gives managed credits but offers no model`);
    }
  }
  return problems;
}
