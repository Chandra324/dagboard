// Type-checks a workspace package with TypeScript 7, the native compiler, which is several times
// faster than TypeScript 5 and checks with several threads. ESLint and the editors keep
// TypeScript 5, the root's `typescript`, since typescript-eslint doesn't support TypeScript 7 yet:
// TypeScript 7 is the root's `typescript7` dev dependency, and only this script runs it.
// From a package's folder:
//   node <path to common/workspace>/typecheck.mjs [-p tsconfig.json]
// It takes tsc's arguments. Like tsc, it keeps what it checked in the tsconfig's tsbuildinfo, and
// the next run re-checks only the files that changed and those that may depend on them.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The path of TypeScript 7's tsc script, which runs the compiler built for this platform.
 * @returns {string}
 */
export function tsc() {
  const manifest = createRequire(import.meta.url).resolve('typescript7/package.json');
  return join(dirname(manifest), 'bin', 'tsc');
}

function main() {
  const result = spawnSync(process.execPath, [tsc(), ...process.argv.slice(2)], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
