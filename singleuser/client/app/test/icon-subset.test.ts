// The app's icon subset: src/icons/subset.json is what vite/icon-subset.ts writes for
// the code as it is, and the script takes the names that the code writes, from the sets the app
// installs, under the licences it allows.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { iconifyPrefixes, installedSet, SUBSET, subset, subsetFile, usedIcons, type IconSet } from '../vite/icon-subset.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'icon-subset-'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

const PREFIXES = new Set(['tabler', 'logos', 'mdi', 'typcn']);

/** A set with the given licence, and the icons `a` and `b`, where `c` is an alias of `b`. */
const set = (prefix: string, spdx: string): IconSet => ({
  prefix,
  info: { name: `${prefix} icons`, author: { name: 'Someone' }, license: { title: spdx, spdx } },
  icons: { a: { body: '<path d="M0 0"/>' }, b: { body: '<path d="M1 1"/>' } },
  aliases: { c: { parent: 'b' } },
  width: 24,
  height: 24,
});

describe("the app's icon subset", () => {
  it('is up to date with the code: run npm run icons --workspace @microquant/app', () => {
    expect(readFileSync(SUBSET, 'utf8')).toBe(subsetFile());
  });

  it('holds the icon that a name the app lacks draws', () => {
    const tabler = (JSON.parse(readFileSync(SUBSET, 'utf8')) as IconSet[]).find((it) => it.prefix === 'tabler');
    expect(tabler?.icons['layout-dashboard']).toBeDefined();
  });
});

describe('the icon subset script', () => {
  it("takes the code's quoted names, as prefix:name and tabler-name, but not from tests, mocks or other strings", () => {
    write('common/client/a.tsx', `// draws \`tabler:d\`\nconst icons = ['tabler:a', "logos:a", 'tabler-b']; import fs from 'node:fs';`);
    write('singleuser/app/src/b.ts', `export const ICON = 'tabler:c';`);
    write('common/client/a.test.tsx', `const icon = 'typcn:a';`);
    write('common/client/mocks/data.ts', `const icon = 'typcn:b';`);
    write('singleuser/app/test/app.tsx', `const icon = 'mdi:a';`);
    write('common/client/notes.json', `{ "icon": "mdi:b" }`);

    expect(usedIcons(root, PREFIXES)).toEqual([
      { prefix: 'logos', name: 'a', file: 'common/client/a.tsx' },
      { prefix: 'tabler', name: 'a', file: 'common/client/a.tsx' },
      { prefix: 'tabler', name: 'b', file: 'common/client/a.tsx' },
      { prefix: 'tabler', name: 'c', file: 'singleuser/app/src/b.ts' },
    ]);
  });

  it('keeps the used icons of each set, with an alias and its parent, and the set\'s info and box', () => {
    const used = [
      { prefix: 'tabler', name: 'a', file: 'a.ts' },
      { prefix: 'tabler', name: 'c', file: 'a.ts' },
    ];

    expect(subset(used, (prefix) => set(prefix, 'MIT'))).toEqual([
      {
        prefix: 'tabler',
        info: set('tabler', 'MIT').info,
        icons: { a: { body: '<path d="M0 0"/>' }, b: { body: '<path d="M1 1"/>' } },
        aliases: { c: { parent: 'b' } },
        width: 24,
        height: 24,
      },
    ]);
  });

  it("fails on a set the app doesn't install, an icon its set lacks, and a licence it doesn't allow", () => {
    const sets: Record<string, IconSet> = { tabler: set('tabler', 'MIT'), typcn: set('typcn', 'CC-BY-SA-4.0') };
    const used = [
      { prefix: 'mdi', name: 'home', file: 'a.ts' },
      { prefix: 'tabler', name: 'missing', file: 'b.ts' },
      { prefix: 'typcn', name: 'a', file: 'c.ts' },
    ];

    expect(() => subset(used, (prefix) => sets[prefix])).toThrow(
      [
        "The app's icons:",
        "mdi:home (a.ts): the app doesn't install @iconify-json/mdi",
        'tabler:missing (b.ts): tabler icons has no such icon',
        'typcn:a (c.ts): typcn icons is under CC-BY-SA-4.0, which isn\'t one of MIT, ISC, 0BSD, BSD-2-Clause, BSD-3-Clause, Apache-2.0, CC0-1.0, CC-BY-4.0, PSF-2.0, MPL-2.0',
      ].join('\n'),
    );
  });

  it("reads the installed sets and Iconify's prefixes", () => {
    expect(installedSet('tabler')?.info.license.spdx).toBe('MIT');
    expect(installedSet('mdi')).toBeUndefined();
    expect(iconifyPrefixes()).toContain('mdi');
    expect(iconifyPrefixes()).not.toContain('node');
  });
});
