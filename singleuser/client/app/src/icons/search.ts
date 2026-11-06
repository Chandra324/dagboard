// The dagboard icon picker's search, as ui-core's searchIcons slot: Tabler's full set,
// by name and alias, which loads on the first search. Tabler draws most of the app's own icons, and
// one MIT set needs no visible credit.
import type { IconifyJSON } from '@iconify/react/offline';
import { loadTabler } from './store.ts';

/** The most icons a term adds, as Iconify's search API gives by default. */
export const TERM_LIMIT = 64;

let names: string[] | undefined;

/** Tabler's icon and alias names, sorted. */
function tablerNames(set: IconifyJSON): string[] {
  names ??= [...Object.keys(set.icons), ...Object.keys(set.aliases ?? {})].sort();
  return names;
}

/**
 * How well `name` matches `term`, lower being better: the name itself, a name that starts with it,
 * one with a word that starts with it, then one that holds it. Undefined when it doesn't.
 */
function rank(name: string, term: string): number | undefined {
  if (name === term) return 0;
  if (name.startsWith(term)) return 1;
  if (name.includes(`-${term}`)) return 2;
  if (name.includes(term)) return 3;
  return undefined;
}

/**
 * The Tabler icons that match each term of `query`, as `tabler:name`, best first and at most
 * TERM_LIMIT a term. A term is a name or part of one, written `term` or `tabler:term`, and the
 * query separates terms with spaces or commas, as Iconify's search did. A term of another set
 * finds nothing.
 */
export async function searchIcons(query: string): Promise<string[]> {
  const terms = query.toLowerCase().match(/[^\s,]+/g) ?? [];
  if (terms.length === 0) return [];
  const all = tablerNames(await loadTabler());
  const found = new Set<string>();
  for (const term of terms) {
    const [prefix, name] = term.includes(':') ? term.split(':', 2) : ['tabler', term];
    if (prefix !== 'tabler' || !name) continue;
    all
      .flatMap((candidate) => {
        const order = rank(candidate, name);
        return order === undefined ? [] : [{ candidate, order }];
      })
      .sort((a, b) => a.order - b.order || a.candidate.localeCompare(b.candidate))
      .slice(0, TERM_LIMIT)
      .forEach(({ candidate }) => found.add(`tabler:${candidate}`));
  }
  return [...found];
}
