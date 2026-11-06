// The plans, Free, Pro and Enterprise, and the bundles Plus and
// Max, in plans/plans.json: their ids and titles, which the Pro page shows, and the limits
// the account service reads, managed AI credits and storage. A server may keep a table of its own, with more features and limits, keyed
// by the same plan ids.
import table from '../plans/plans.json' with { type: 'json' };

/** A feature: a flag that a plan includes or not, or a limit, such as seats, that each plan sets. */
export type PlanFeature = { id: string; kind: 'flag' | 'limit'; title: string };

/** A plan: the flags it includes, and its maximum for every limit, or null for no maximum. */
export type Plan = { id: string; title: string; features: string[]; limits: Record<string, number | null> };

/**
 * The plans and their features, in the order a page lists them. A plan that's suspended or
 * cancelled gives the fallback plan's features and limits instead of its own.
 */
export type PlansTable = { features: PlanFeature[]; plans: Plan[]; fallback: string };

/** The table in plans/plans.json. */
export const PLANS: PlansTable = table as PlansTable;

/** What's wrong with a table, one line per problem: empty when it's sound. */
export function plansProblems(plans: PlansTable): string[] {
  const problems: string[] = [];
  const features = new Map<string, PlanFeature>();
  for (const feature of plans.features) {
    if (features.has(feature.id)) problems.push(`the feature ${feature.id} is listed twice`);
    if (feature.kind !== 'flag' && feature.kind !== 'limit') {
      problems.push(`the feature ${feature.id} is neither a flag nor a limit`);
    }
    features.set(feature.id, feature);
  }
  const limits = plans.features.filter((feature) => feature.kind === 'limit').map((feature) => feature.id);
  const ids = new Set<string>();
  for (const plan of plans.plans) {
    if (ids.has(plan.id)) problems.push(`the plan ${plan.id} is listed twice`);
    ids.add(plan.id);
    for (const id of new Set(plan.features)) {
      const feature = features.get(id);
      if (feature === undefined) problems.push(`the plan ${plan.id} includes ${id}, which isn't a feature`);
      else if (feature.kind !== 'flag') problems.push(`the plan ${plan.id} includes ${id}, which isn't a flag`);
    }
    if (new Set(plan.features).size !== plan.features.length) {
      problems.push(`the plan ${plan.id} includes a feature twice`);
    }
    for (const [id, value] of Object.entries(plan.limits)) {
      if (!limits.includes(id)) {
        problems.push(`the plan ${plan.id} sets ${id}, which isn't a limit`);
      } else if (value !== null && !(Number.isSafeInteger(value) && value >= 0)) {
        problems.push(`the plan ${plan.id} sets ${id} to ${value}, not a whole number of 0 or more`);
      }
    }
    for (const id of limits) {
      if (!(id in plan.limits)) problems.push(`the plan ${plan.id} doesn't set ${id}`);
    }
  }
  if (!ids.has(plans.fallback)) problems.push(`the fallback ${plans.fallback} isn't a plan`);
  return problems;
}
