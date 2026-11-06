// A fixture's `<n>.filter.jq` keeps the stable part of a response before it is compared, as
// test.sh applies it with `jq -c -f` (test.sh:161-163). It runs through the jq on the PATH.

import { spawnSync } from 'node:child_process';

/** Applies the jq filter in `file` to `response`. Throws if jq is missing or fails. */
export function applyFilter(file: string, response: unknown): unknown {
  const jq = spawnSync('jq', ['-c', '-f', file], { input: JSON.stringify(response), encoding: 'utf8' });
  if (jq.error) {
    const missing = (jq.error as NodeJS.ErrnoException).code === 'ENOENT';
    throw new Error(missing ? `${file} needs jq, which isn't installed` : `jq failed: ${jq.error.message}`);
  }
  if (jq.status !== 0) {
    throw new Error(`jq failed on ${file}: ${jq.stderr.trim()}`);
  }
  const outputs = jq.stdout.split('\n').filter((line) => line.trim() !== '');
  if (outputs.length !== 1) {
    throw new Error(`${file} gave ${outputs.length} values, not one`);
  }
  return JSON.parse(outputs[0]);
}
