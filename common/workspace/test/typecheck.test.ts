// typecheck.mjs checks a package with TypeScript 7, while ESLint keeps TypeScript 5.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { tsc } from '../typecheck.mjs';
import { json, node, tree } from '../test-tree.mjs';

const script = fileURLToPath(new URL('../typecheck.mjs', import.meta.url));
const options = { target: 'ES2022', lib: ['ES2022'], module: 'ESNext', moduleResolution: 'Bundler', types: [], strict: true, noEmit: true, incremental: true, allowImportingTsExtensions: true, skipLibCheck: true };
const files = {
  'tsconfig.json': json({ compilerOptions: options, include: ['src'] }),
  'src/shapes.ts': 'export function area(side: number): number {\n  return side * side;\n}\n',
};

test('runs TypeScript 7', () => {
  const manifest = JSON.parse(readFileSync(join(dirname(dirname(tsc())), 'package.json'), 'utf8'));
  expect(manifest.version).toMatch(/^7\./);
});

test('passes on a package without errors, and fails on one with an error, again once it has a tsbuildinfo', async () => {
  const good = tree(files);
  expect(await node(script, [], good)).toEqual({ code: 0, output: '' });
  const bad = tree({ ...files, 'src/shapes.ts': `${files['src/shapes.ts']}export const wrong: number = 'one';\n` });
  for (let run = 0; run < 2; run++) {
    const { code, output } = await node(script, [], bad);
    expect(code).toBe(1);
    expect(output).toContain("src/shapes.ts(4,14): error TS2322: Type 'string' is not assignable to type 'number'.");
  }
});

test('checks the tsconfig that -p names', async () => {
  const root = tree({ ...files, 'tsconfig.other.json': json({ compilerOptions: options, include: ['other'] }), 'other/wrong.ts': "export const wrong: number = 'one';\n" });
  expect((await node(script, [], root)).code).toBe(0);
  expect((await node(script, ['-p', 'tsconfig.other.json'], root)).code).not.toBe(0);
});
