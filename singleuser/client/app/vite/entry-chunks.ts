// The entries' chunks: the modules that two or more entries of the build import
// statically, such as index.html and the MCP app's, go in one chunk for each set of entries, as
// Rollup split them. Rolldown, which Vite 8 bundles with, splits them also by the lazy chunks that
// share them, which gave index.html some 170 small files to load first, over the budget for
// Python's first visit with Brotli, which compresses each file on its own (BUDGETS in
// build/release.ts). An entry's own modules stay in its chunk: a group that took them would take
// the entry's module too, and the other entries would then import that chunk, and run it. Modules
// that only lazy chunks import are left to Rolldown's own splitting.
import { basename, dirname, extname } from 'node:path';
import type { Rolldown } from 'vite';

type ModuleGraph = Pick<Rolldown.ChunkingContext, 'getModuleInfo'>;

/** An entry's name in its chunks' names: its file's, or its folder's for a main.tsx. */
export function entryName(id: string): string {
  const name = basename(id, extname(id));
  return name === 'main' ? basename(dirname(id)) : name;
}

/** The entries of the build that import `id` statically, through other modules if need be. */
function staticEntries(id: string, graph: ModuleGraph): string[] {
  const entries = new Set<string>();
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length > 0) {
    const info = graph.getModuleInfo(queue.shift()!);
    if (!info) continue;
    if (info.isEntry) entries.add(info.id);
    for (const importer of info.importers) {
      if (!seen.has(importer)) {
        seen.add(importer);
        queue.push(importer);
      }
    }
  }
  return [...entries].sort();
}

/** The chunk a module goes in: one named after the entries that import it statically, when there are two or more. */
export function entryChunkName(id: string, graph: ModuleGraph): string | null {
  const entries = staticEntries(id, graph);
  return entries.length < 2 ? null : [...new Set(entries.map(entryName))].sort().join('-and-');
}

/** The code splitting group that puts the modules entries share in their chunks. */
export function entryChunks(): Rolldown.CodeSplittingGroup {
  const names = new Map<string, string | null>();
  return {
    name: (id, graph) => {
      if (!names.has(id)) names.set(id, entryChunkName(id, graph));
      return names.get(id)!;
    },
  };
}
