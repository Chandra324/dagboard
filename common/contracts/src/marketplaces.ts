// The cloud marketplaces that sell the multi-user edition's plans: one list,
// plans/marketplaces.json, that studio's Billing page and welcome page and the single-user app's Pro
// page read, as the plans table is one list. A marketplace's listing has its url once
// it's live; until then it's null, and the pages say it's coming.
import table from '../plans/marketplaces.json' with { type: 'json' };

/** A marketplace: its id, such as gcp, its name, and its listing's address, or null while there's none. */
export type Marketplace = { id: string; title: string; url: string | null };

/** The list of marketplaces. */
export type MarketplacesTable = { marketplaces: Marketplace[] };

/** The list in plans/marketplaces.json. */
export const MARKETPLACES: MarketplacesTable = table;

/** The marketplace with this id, such as gcp. */
export function marketplaceOf(id: string | undefined, list: MarketplacesTable = MARKETPLACES): Marketplace | undefined {
  return list.marketplaces.find((marketplace) => marketplace.id === id);
}

/** The marketplaces whose listings are live, in the list's order. */
export function listedMarketplaces(list: MarketplacesTable = MARKETPLACES): Marketplace[] {
  return list.marketplaces.filter((marketplace) => marketplace.url !== null);
}

/** What's wrong with a list, one line per problem: empty when the pages can read it. */
export function marketplacesProblems(list: MarketplacesTable): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const marketplace of list.marketplaces) {
    const { id, title, url } = marketplace;
    if (!/^[a-z][a-z0-9]{1,9}$/.test(id ?? '')) problems.push(`the id ${id} isn't 2 to 10 lower-case letters and digits`);
    if (ids.has(id)) problems.push(`the marketplace ${id} is listed twice`);
    ids.add(id);
    if (typeof title !== 'string' || !title.trim()) problems.push(`the marketplace ${id} has no title`);
    if (url !== null) {
      let parsed: URL | undefined;
      try {
        parsed = new URL(url);
      } catch {
        parsed = undefined;
      }
      if (parsed?.protocol !== 'https:' || parsed.username || parsed.password) {
        problems.push(`the marketplace ${id}'s listing ${url} isn't an https:// address`);
      }
    }
  }
  return problems;
}
