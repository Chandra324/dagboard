import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MIN_NODE, nodeRefusal } from '../src/node-check.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../src/node-check.mjs', import.meta.url));

describe('nodeRefusal', () => {
  it("is the root package.json's engines", () => {
    const { engines } = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8')) as { engines: { node: string } };
    expect(engines.node).toBe(`>=${MIN_NODE}`);
  });

  it('refuses a Node older than 22.13, saying what to do', () => {
    expect(nodeRefusal('18.19.0')).toBe('npm run su needs Node 22.13 or later, and this is Node 18.19.0: install a newer one, such as with `nvm install 22`.');
    expect(nodeRefusal('20.18.1')).toMatch(/this is Node 20\.18\.1/);
    expect(nodeRefusal('22.12.0')).toMatch(/needs Node 22\.13 or later/);
  });

  it('lets 22.13 and later run', () => {
    for (const version of ['22.13.0', '22.22.0', 'v23.0.0', '24.1.0']) {
      expect(nodeRefusal(version), version).toBeUndefined();
    }
  });

  it("runs as npm run su's first step, which passes on this Node", () => {
    const run = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    expect({ status: run.status, stderr: run.stderr }).toEqual({ status: 0, stderr: '' });
  });
});
