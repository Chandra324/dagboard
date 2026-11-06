// The message of a sync's commit to a repo: what was saved, as the user names it, such as
// `Save dagboard "Prices"`, from the paths the commit writes and removes in the repo layout. The
// files the sync derives from the rest, such as the lock and the README, go unnamed.

import { brickOfPath } from '@microquant/contracts/repo-layout';
import { titleOf } from '../../bundles/repo.ts';

type Kind = 'dagboard' | 'brick' | 'data file' | 'widget';

// What a path saves, by kind and name: a dagboard's `.dgb`, results or snapshot, a brick of the
// package, a data file or a widget's file, or nothing for a file the sync derives
function savedBy(path: string): { kind: Kind; name: string } | undefined {
  const title = titleOf(path);
  if (title !== undefined) {
    return { kind: 'dagboard', name: title };
  }
  if (path.startsWith('data/')) {
    return { kind: 'data file', name: path.slice('data/'.length) };
  }
  const [top, ...rest] = path.split('/');
  if (top === 'widgets' && rest.length > 1) {
    return { kind: 'widget', name: rest[0] };
  }
  const brick = top.startsWith('.') || top === 'conflicts' || rest.length === 0 ? undefined : brickOfPath(rest.join('/'));
  return brick === undefined ? undefined : { kind: 'brick', name: brick };
}

const ORDER: readonly Kind[] = ['dagboard', 'brick', 'widget', 'data file'];

// `dagboard "Prices"`, or `dagboards "A" and "B"`, and so on for each kind, joined
function named(paths: string[]): string | undefined {
  const byKind = new Map<Kind, Set<string>>();
  for (const path of paths) {
    const saved = savedBy(path);
    if (saved !== undefined) {
      byKind.set(saved.kind, (byKind.get(saved.kind) ?? new Set()).add(saved.name));
    }
  }
  const parts = ORDER.flatMap((kind) => {
    const names = [...(byKind.get(kind) ?? [])].sort().map((name) => JSON.stringify(name));
    return names.length === 0 ? [] : [`${names.length === 1 ? kind : `${kind}s`} ${list(names)}`];
  });
  return parts.length === 0 ? undefined : list(parts);
}

const list = (items: string[]): string => (items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** The commit's message, for the paths it writes and removes. */
export function commitMessage(written: string[], removed: string[]): string {
  const saved = named(written);
  const gone = named(removed);
  if (saved !== undefined && gone !== undefined) {
    return `Save ${saved}; remove ${gone}`;
  }
  if (saved !== undefined) {
    return `Save ${saved}`;
  }
  if (gone !== undefined) {
    return `Remove ${gone}`;
  }
  return 'Update the workspace';
}
