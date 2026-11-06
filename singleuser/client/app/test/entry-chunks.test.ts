// The entries' chunks: each module that two or more entries import statically goes in the
// chunk of the entries that import it, and the rest is left to Rolldown.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { entryChunkName, entryChunks, entryName } from '../vite/entry-chunks.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'entry-chunks-'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

/** A module graph of `imports`, by importer, whose entries are `entries`. */
function graph(entries: string[], imports: Record<string, string[]>) {
  const ids = new Set([...entries, ...Object.keys(imports), ...Object.values(imports).flat()]);
  const importers = (id: string) => Object.keys(imports).filter((from) => imports[from]!.includes(id));
  return { getModuleInfo: (id: string) => (ids.has(id) ? ({ id, isEntry: entries.includes(id), importers: importers(id) } as never) : null) };
}

describe('the chunks', () => {
  it("are named after an entry's file, or its folder's for a main.tsx", () => {
    expect(entryName('/app/index.html')).toBe('index');
    expect(entryName('/app/src/mcp-app/main.tsx')).toBe('mcp-app');
  });

  it('put a module in the chunk of the entries that import it statically, through a cycle too, and leave the rest', () => {
    const modules = graph(['/a/index.html', '/a/src/mcp-app/main.tsx'], {
      '/a/index.html': ['/a/page.ts', '/a/shared.ts'],
      '/a/src/mcp-app/main.tsx': ['/a/shared.ts'],
      '/a/shared.ts': ['/a/cycle.ts'],
      '/a/cycle.ts': ['/a/shared.ts'],
      '/a/lazy.ts': ['/a/only-lazy.ts'],
    });
    expect(entryChunkName('/a/page.ts', modules)).toBeNull();
    expect(entryChunkName('/a/cycle.ts', modules)).toBe('index-and-mcp-app');
    expect(entryChunkName('/a/only-lazy.ts', modules)).toBeNull();
  });

  it("load what two entries share in one chunk, whatever lazy chunks share it, and neither entry's own code", async () => {
    write('app/index.html', '<!doctype html><script type="module" src="./main.js"></script>');
    write('app/main.js', "import { a } from './a.js';\nimport { b } from './b.js';\nconsole.log(a, b);\nimport('./lazy1.js');\nimport('./lazy2.js');");
    write('app/other.html', '<!doctype html><script type="module" src="./other.js"></script>');
    write('app/other.js', "import { a } from './a.js';\nimport { b } from './b.js';\nconsole.log(a, b, 'other');");
    write('app/a.js', 'export const a = { name: "a" };');
    write('app/b.js', 'export const b = { name: "b" };');
    write('app/lazy1.js', "import { a } from './a.js';\nconsole.log(a, 1);");
    write('app/lazy2.js', "import { b } from './b.js';\nconsole.log(b, 2);");

    await build({
      root: join(root, 'app'),
      configFile: false,
      logLevel: 'silent',
      build: {
        outDir: join(root, 'dist'),
        rolldownOptions: { input: { index: join(root, 'app', 'index.html'), other: join(root, 'app', 'other.html') }, output: { codeSplitting: { groups: [entryChunks()] } } },
      },
    });

    const html = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
    const first = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(([, file]) => file!);
    const code = first.map((file) => readFileSync(join(root, 'dist', file), 'utf8')).join('\n');
    expect(code).toMatch(/name:\s*["`]a["`]/);
    expect(code).toMatch(/name:\s*["`]b["`]/);
    const assets = readdirSync(join(root, 'dist', 'assets'));
    expect(first.map((file) => file.replace(/-[\w-]{8}\.js$/, ''))).toEqual(['assets/index', 'assets/index-and-other']);
    expect(assets.filter((file) => /^lazy[12]-/.test(file))).toHaveLength(2);
    // The other page imports what it shares with index.html, and not index.html's own script
    const other = readFileSync(join(root, 'dist', 'assets', assets.find((file) => file.startsWith('other-'))!), 'utf8');
    expect([...other.matchAll(/from\s*"\.\/([^"]+)"/g)].map(([, file]) => file)).toEqual([first[1]!.slice('assets/'.length)]);
  });
});
