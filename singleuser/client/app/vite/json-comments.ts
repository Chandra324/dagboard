// The JSON files' notes: the `$comment` at the top of a JSON file, such as the AI contracts'
// in common/contracts/ai/, is for people reading the repo, and the app's code reads none. Rollup
// left out those the code didn't reach; Rolldown, which Vite 8 bundles with, keeps the whole object
// a JSON file's default import gives. So the build drops them before Vite reads the file as a
// module, which keeps the widget catalogue's note, which names the multi-user script that
// generates it, out of what the artifact scan reads, and the notes' bytes out of the
// bundles. A `$comment` deeper in, such as a schema's, stays, since it's part of the value.
import type { Plugin } from 'vite';

/** `code`, a JSON file's text, without the `$comment` of its top-level object; undefined when it has none. */
export function withoutTopComment(code: string): string | undefined {
  const value: unknown = JSON.parse(code);
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !Object.hasOwn(value, '$comment')) {
    return undefined;
  }
  const rest = { ...(value as Record<string, unknown>) };
  delete rest.$comment;
  return JSON.stringify(rest);
}

/** Drops the top-level `$comment` of every JSON file the build imports as a module, the workers' included. */
export function jsonComments(): Plugin {
  return {
    name: 'json-comments',
    apply: 'build',
    enforce: 'pre',
    transform: {
      // A JSON file imported as a module: not as ?raw or ?url text
      filter: { id: /\.json$/ },
      handler(code) {
        const stripped = withoutTopComment(code);
        return stripped === undefined ? undefined : { code: stripped, map: null };
      },
    },
  };
}
