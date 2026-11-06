// Private source maps for the error reports: when the build sends error reports, it
// writes a source map of each script, hidden, so no script names its map, and puts the maps in a
// folder beside the build's, <outDir>-sourcemaps/, at the same paths, rather than in it. So the
// host never serves them, and the artifact scan, which fails on any .map in the build,
// passes. The release build uploads that folder to Sentry when a person gives it the token
// (build/release.ts).
//
// Each of the page's scripts gets a debug ID, as Sentry's bundler plugins give one: a first line
// that files the ID under the script's URL in `_sentryDebugIds`, where the SDK finds it for each
// frame of a report, and a last line, `//# debugId=<id>`, which its map's `debugId` repeats
// (TC39's debug ID proposal). Sentry finds a frame's map by that ID, whatever the release or the
// host. The ID is a hash of the script, so a build of the same code gives the same files. The
// folder keeps a copy of each script beside its map, which the upload pairs them by. The workers'
// maps, which Vite adds to the main bundle, move too; their scripts get no ID, since only the page
// reports errors.
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Plugin, Rollup } from 'vite';

/** The folder of the build in `outDir`'s source maps: `<outDir>-sourcemaps`. */
export function sourceMapsDir(outDir: string): string {
  return `${outDir.replace(/[\\/]+$/, '')}-sourcemaps`;
}

/** The debug ID of a script whose code is `code`: a UUID from its hash. */
export function debugId(code: string): string {
  const hex = createHash('sha256').update(code).digest('hex');
  // Version 4 and the RFC 4122 variant, as Sentry's are
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The first line of a script with debug ID `id`, which files it under the script's URL, from a stack of its own. */
export const debugIdLine = (id: string): string =>
  `{try{let g=globalThis,s=new g.Error().stack;s&&((g._sentryDebugIds=g._sentryDebugIds||{})[s]=${JSON.stringify(id)})}catch{}}`;

/** Gives `chunk` its debug ID, in its code and in `map`, its source map, whose lines it moves down one. */
function withDebugId(chunk: Rollup.OutputChunk, map: Rollup.OutputAsset): void {
  const id = debugId(chunk.code);
  chunk.code = `${debugIdLine(id)}\n${chunk.code}\n//# debugId=${id}\n`;
  const parsed = JSON.parse(String(map.source)) as { mappings: string; debugId?: string; debug_id?: string };
  // The new first line has no mappings
  parsed.mappings = `;${parsed.mappings}`;
  parsed.debugId = id;
  // The field Sentry's tools read before TC39's
  parsed.debug_id = id;
  map.source = JSON.stringify(parsed);
}

/** Writes hidden source maps beside the build, in sourceMapsDir(), never in it, with the page's scripts' debug IDs. */
export function sourceMaps(): Plugin {
  let dir: string;
  return {
    name: 'microquant:source-maps',
    apply: 'build',
    // After vite:worker has added the workers' scripts and maps, and the scripts are minified
    enforce: 'post',
    config: () => ({ build: { sourcemap: 'hidden' } }),
    configResolved(config) {
      dir = sourceMapsDir(resolve(config.root, config.build.outDir));
    },
    buildStart() {
      // A build's maps only, as Vite empties its folder
      rmSync(dir, { recursive: true, force: true });
    },
    generateBundle: {
      // After Vite's own, which writes the preloads into the scripts and their maps
      order: 'post',
      handler(_, bundle) {
        const write = (fileName: string, contents: string | Uint8Array) => {
          const to = join(dir, fileName);
          mkdirSync(dirname(to), { recursive: true });
          writeFileSync(to, contents);
        };
        for (const [fileName, file] of Object.entries(bundle)) {
          if (!fileName.endsWith('.map') || file.type !== 'asset') {
            continue;
          }
          const script = bundle[fileName.slice(0, -'.map'.length)];
          if (script?.type === 'chunk') {
            withDebugId(script, file);
            write(script.fileName, script.code);
          }
          write(fileName, file.source);
          delete bundle[fileName];
        }
      },
    },
  };
}
