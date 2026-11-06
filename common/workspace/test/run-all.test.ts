// run-all.mjs runs a script in every workspace package that has it, the packages that depend on the
// most others first, and fails when any of them fails.
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { packagesWith } from '../run-all.mjs';
import { json, node, tree } from '../test-tree.mjs';

const script = fileURLToPath(new URL('../run-all.mjs', import.meta.url));

const pkg = (name: string, scripts: Record<string, string>, dependencies: Record<string, string> = {}) =>
  json({ name, scripts, dependencies });

const files = {
  'package.json': json({ private: true, workspaces: ['common/*', 'singleuser/*', '!singleuser/spikes'] }),
  'common/model/package.json': pkg('model', { check: 'node -e "console.log(\'model ok\')"' }),
  'common/ui/package.json': pkg('ui', { check: 'node -e "console.log(\'ui ok\')"' }, { model: '*' }),
  'singleuser/app/package.json': pkg('app', { check: 'node -e "console.log(process.argv[1])"' }, { ui: '*', react: '*' }),
  'singleuser/docs/package.json': pkg('docs', { other: 'true' }),
  'singleuser/spikes/package.json': pkg('spike', { check: 'false' }),
};

test('lists the packages with the script, those that reach the most others first', () => {
  expect(packagesWith(tree(files), 'check').map((p) => p.location)).toEqual(['singleuser/app', 'common/ui', 'common/model']);
});

test('runs the script in each package with the arguments after --', async () => {
  const { code, output } = await node(script, ['check', '--jobs', '2', '--', 'from-root'], tree(files));
  expect(code).toBe(0);
  expect(output).toContain('npm run check in 3 packages, 2 at a time');
  expect(output).toMatch(/✓ common\/model \([\d.]+ s\)\nmodel ok/);
  expect(output).toMatch(/✓ singleuser\/app \([\d.]+ s\)\nfrom-root/);
  expect(output).not.toContain('docs');
});

test('runs every package and fails, naming those that failed', async () => {
  const root = tree({ ...files, 'common/ui/package.json': pkg('ui', { check: 'node -e "console.log(\'ui broke\'); process.exit(3)"' }) });
  const { code, output } = await node(script, ['check'], root);
  expect(code).toBe(1);
  expect(output).toMatch(/✗ common\/ui \([\d.]+ s\)\nui broke/);
  expect(output).toContain('model ok');
  expect(output).toContain('npm run check failed in: common/ui');
});
