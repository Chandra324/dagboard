// The CPython that builds the Pyodide host's assets when none is named: python3.14 where
// it's on PATH, since python3 may be another version beside it, else python3. build/assets.ts and
// npm run su (singleuser/dev) both take it. It needs only Node's own modules, as build/inputs.ts.

import { spawnSync } from 'node:child_process';

const runs = (command: string): boolean => spawnSync(command, ['--version'], { stdio: 'ignore' }).status === 0;

/** python3.14 where it runs, else python3. */
export function defaultPython(found: (command: string) => boolean = runs): string {
  return found('python3.14') ? 'python3.14' : 'python3';
}
