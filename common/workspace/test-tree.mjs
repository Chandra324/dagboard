// Sample repos for the tests of scripts that read a repo, such as this package's checks: a
// Vitest test writes the files it needs into a new folder, runs the script there, and the folders
// are deleted once the test file is done.
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll } from 'vitest';

/** @type {string[]} */
const roots = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/**
 * Writes files, keyed by their path from the repo root, into a new folder, and returns it. A value
 * starting with "-> " makes a symlink to the rest of the value instead.
 * @param {Record<string, string>} files
 * @returns {string}
 */
export function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'mq-workspace-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    if (content.startsWith('-> ')) symlinkSync(content.slice(3), file);
    else writeFileSync(file, content);
  }
  return root;
}

/**
 * Runs a Node script in cwd, returning its exit code and everything it printed.
 * @param {string} script
 * @param {string[]} args
 * @param {string} cwd
 * @returns {Promise<{ code: number; output: string }>}
 */
export function node(script, args, cwd) {
  return new Promise((resolve) => {
    execFile(process.execPath, [script, ...args], { cwd }, (error, stdout, stderr) => {
      resolve({ code: error ? Number(error.code ?? 1) : 0, output: stdout + stderr });
    });
  });
}

/** @param {unknown} value */
export const json = (value) => JSON.stringify(value);
