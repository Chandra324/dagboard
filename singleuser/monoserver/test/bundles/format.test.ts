// Bundle format v1 on its own, with no store: file names, JSON and zip entries that give the same
// bytes for the same contents, in any time zone, and reading back what was written, settings
// included. Also what writing and reading refuse.

import { unzipSync } from 'fflate';
import { create, fromJson } from '@bufbuild/protobuf';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { DagResultsSchema } from '@microquant/contracts/shared/dag';
import { DagboardSchema } from '@microquant/contracts/shared/dagboard';
import { FunctionInfoSchema } from '@microquant/contracts/shared/faasd';
import { AppearanceSchema, UserSettingsSchema } from '@microquant/contracts/shared/settings';
import { afterEach, describe, expect, it } from 'vitest';
import {
  canonicalJson, fileName, idOfFileName, peekBundle, readBundle, writeBundle, type BundleContents,
} from '../../src/bundles/index.ts';
import { zip } from '../../src/bundles/files.ts';
import { PYODIDE, PYODIDE_ID } from './fixtures.ts';

const brick = (code: string) => fromJson(FunctionInfoSchema, { metadata: { doc: code, runtimeEnvId: PYODIDE_ID }, code });

const CONTENTS: BundleContents = {
  build: 'test',
  runtimes: [PYODIDE],
  dagboards: [
    {
      id: 'Market Movers',
      dagboard: fromJson(DagboardSchema, { dag: { nodes: { '2': { function: { functionId: '_private/up' } }, '10': { widget: {} } } }, tabs: [{ name: 'Main' }] }),
      searchMetadata: { singleValue: { description: 'Movers', icon: 'typcn:chart-line' }, multiValue: { tags: { items: ['example'] } } },
      snapshot: fromJson(DagResultsSchema, { results: [{ id: 2, results: { items: [] } }], computationUuid: 'run' }),
    },
    { id: 'A/B', dagboard: create(DagboardSchema), searchMetadata: null },
  ],
  functions: [{ id: '_private/up', info: brick('def handle(x): return x') }],
  data: [{ path: 'prices/aapl.csv', bytes: new TextEncoder().encode('date,close\n') }, { path: 'b.bin', bytes: new Uint8Array([0, 255]) }],
};

const SETTINGS: BundleContents['settings'] = {
  user: { id: 'studio.settings', userSettings: fromJson(UserSettingsSchema, { favourites: ['a'], siteAppearance: { colorScheme: 'dark', styles: { b: 1 } } }) },
  appearance: { id: 'studio.settings', appearance: fromJson(AppearanceSchema, { primaryColor: 'teal', customCss: '.a {}' }) },
};

const rejection = (call: () => unknown): RpcError => {
  try {
    call();
  } catch (err) {
    expect(err).toBeInstanceOf(RpcError);
    return err as RpcError;
  }
  return expect.unreachable('the call should have failed');
};

const files = (bytes: Uint8Array): Record<string, Uint8Array> => unzipSync(bytes);
const json = (bytes: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(bytes));

// A bundle's files, changed by `edit`, zipped again
const edited = (bytes: Uint8Array, edit: (entries: Map<string, Uint8Array>) => void): Uint8Array => {
  const entries = new Map(Object.entries(files(bytes)));
  edit(entries);
  return zip(entries);
};
const text = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

describe('file names', () => {
  it('come from ids, keeping letters, digits, _, - and . and encoding the rest, and give the id back', () => {
    expect(fileName('Market Movers')).toBe('Market%20Movers');
    expect(fileName('_private/up')).toBe('_private%2Fup');
    expect(fileName('.hidden')).toBe('%2Ehidden');
    expect(fileName('a.b-c_d')).toBe('a.b-c_d');
    expect(fileName('100%*')).toBe('100%25%2A');
    expect(fileName('Ünïcødé 📈')).toBe('%C3%9Cn%C3%AFc%C3%B8d%C3%A9%20%F0%9F%93%88');
    for (const id of ['Market Movers', '_private/up', '.hidden', '..', '100%*', 'Ünïcødé 📈', 'a\\b', 'CON', "it's (1)"]) {
      expect(fileName(id)).toMatch(/^[A-Za-z0-9_.%-]+$/);
      expect(idOfFileName(fileName(id))).toBe(id);
    }
  });

  it('differ for different ids', () => {
    const ids = ['a b', 'a%20b', 'a+b', 'a/b', 'a%2Fb', '.a', '%2Ea'];
    expect(new Set(ids.map(fileName)).size).toBe(ids.length);
  });
});

describe('canonical JSON', () => {
  it('sorts every object\'s keys, indents by two spaces and ends with a newline', () => {
    const a = new TextDecoder().decode(canonicalJson({ b: [{ y: 1, x: 2 }], a: { '10': true, '2': null, c: 's' } }));
    const b = new TextDecoder().decode(canonicalJson({ a: { c: 's', '2': null, '10': true }, b: [{ x: 2, y: 1 }] }));
    expect(a).toBe(b);
    expect(a).toBe('{\n  "a": {\n    "2": null,\n    "10": true,\n    "c": "s"\n  },\n  "b": [\n    {\n      "x": 2,\n      "y": 1\n    }\n  ]\n}\n');
  });
});

describe('writing', () => {
  const tz = process.env.TZ;
  afterEach(() => {
    if (tz === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = tz;
    }
  });

  it('lays out the manifest, dagboards, bricks, snapshots and data, in path order', () => {
    const bytes = writeBundle(CONTENTS);
    const entries = files(bytes);
    expect(Object.keys(entries)).toEqual([
      'dagboards/A%2FB.json', 'dagboards/Market%20Movers.json', 'data/b.bin', 'data/prices/aapl.csv', 'functions/_private%2Fup.json',
      'manifest.json', 'snapshots/Market%20Movers.json',
    ]);
    expect(json(entries['manifest.json'])).toEqual({
      build: 'test',
      dagboards: [
        { file: 'dagboards/A%2FB.json', id: 'A/B', searchMetadata: null },
        {
          file: 'dagboards/Market%20Movers.json', id: 'Market Movers', snapshot: 'snapshots/Market%20Movers.json',
          searchMetadata: { multiValue: { tags: { items: ['example'] } }, singleValue: { description: 'Movers', icon: 'typcn:chart-line' } },
        },
      ],
      edition: 'single-user',
      formatVersion: 1,
      functions: [{ file: 'functions/_private%2Fup.json', id: '_private/up' }],
      runtimes: [{
        dependencies: [{ name: 'examples', version: '0.1.0' }, { name: 'pandas', version: '2.2.3' }],
        id: PYODIDE_ID, language: 'python', languageVersion: '3.14.2',
      }],
    });
    expect(json(entries['dagboards/Market%20Movers.json'])).toEqual({
      dagboard: { dag: { nodes: { '2': { function: { functionId: '_private/up' } }, '10': { widget: {} } } }, tabs: [{ name: 'Main' }] },
      id: 'Market Movers',
    });
    expect(json(entries['functions/_private%2Fup.json'])).toEqual({
      functionInfo: { code: 'def handle(x): return x', metadata: { doc: 'def handle(x): return x', runtimeEnvId: PYODIDE_ID } }, id: '_private/up',
    });
    expect(json(entries['snapshots/Market%20Movers.json'])).toEqual({
      dagResults: { computationUuid: 'run', results: [{ id: 2, results: {} }] }, id: 'Market Movers',
    });
    expect(new TextDecoder().decode(entries['data/prices/aapl.csv'])).toBe('date,close\n');
    expect([...entries['data/b.bin']]).toEqual([0, 255]);
  });

  it('lays out the settings, with an entry for each in the manifest, and no entries without them', () => {
    const entries = files(writeBundle({ ...CONTENTS, settings: SETTINGS }));
    expect(Object.keys(entries).filter((path) => path.startsWith('settings/'))).toEqual(['settings/appearance.json', 'settings/user.json']);
    expect((json(entries['manifest.json']) as { settings: unknown }).settings).toEqual([
      { file: 'settings/appearance.json', id: 'studio.settings', type: 'mq.settings.Appearance' },
      { file: 'settings/user.json', id: 'studio.settings', type: 'mq.settings.UserSettings' },
    ]);
    expect(json(entries['settings/user.json'])).toEqual({
      id: 'studio.settings', userSettings: { favourites: ['a'], siteAppearance: { colorScheme: 'dark', styles: { b: 1 } } },
    });
    expect(json(entries['settings/appearance.json'])).toEqual({ appearance: { customCss: '.a {}', primaryColor: 'teal' }, id: 'studio.settings' });
    // Without settings, the bytes are those of a bundle written before settings existed
    expect(Buffer.compare(writeBundle({ ...CONTENTS, settings: {} }), writeBundle(CONTENTS))).toBe(0);
    expect(json(files(writeBundle(CONTENTS))['manifest.json'])).not.toHaveProperty('settings');
  });

  it('gives the same bytes for the same contents, in any order and any time zone', () => {
    const reversed: BundleContents = {
      ...CONTENTS,
      dagboards: [...CONTENTS.dagboards].reverse(),
      data: [...CONTENTS.data].reverse(),
    };
    process.env.TZ = 'America/Los_Angeles';
    const west = writeBundle(CONTENTS);
    process.env.TZ = 'Asia/Tokyo';
    const east = writeBundle(reversed);
    expect(Buffer.compare(west, east)).toBe(0);
  });

  it('stamps every entry 1980-01-01 00:00', () => {
    const bytes = writeBundle(CONTENTS);
    // The first local header's DOS time and date
    expect([...bytes.subarray(10, 14)]).toEqual([0, 0, 0x21, 0]);
  });

  it('refuses what reading would refuse', () => {
    const twice = { ...CONTENTS, dagboards: [CONTENTS.dagboards[1], CONTENTS.dagboards[1]] };
    expect(rejection(() => writeBundle(twice)).code).toBe(Code.INVALID_ARGUMENT);
    for (const id of ['_root.lib/examples/math.sqrt', 'test.shared/up', 'up', '_private/a/b', '_private/ up']) {
      expect(rejection(() => writeBundle({ ...CONTENTS, functions: [{ id, info: brick('x') }] })).code).toBe(Code.INVALID_ARGUMENT);
    }
    expect(rejection(() => writeBundle({ ...CONTENTS, functions: [{ id: '_private/x', info: create(FunctionInfoSchema, { code: 'x' }) }] })).message)
      .toMatch(/runtime_env_id/);
    for (const path of ['../x', 'a//b', '/x', 'a\\b', './x']) {
      expect(rejection(() => writeBundle({ ...CONTENTS, data: [{ path, bytes: new Uint8Array() }] })).code).toBe(Code.INVALID_ARGUMENT);
    }
    expect(rejection(() => writeBundle({ ...CONTENTS, dagboards: [{ id: ' padded', dagboard: create(DagboardSchema), searchMetadata: null }] })).code)
      .toBe(Code.INVALID_ARGUMENT);
    expect(rejection(() => writeBundle({ ...CONTENTS, settings: { appearance: { ...SETTINGS.appearance!, id: '' } } })).code).toBe(Code.INVALID_ARGUMENT);
  });
});

describe('reading', () => {
  it('gives back what was written', () => {
    const bundle = readBundle(writeBundle(CONTENTS));
    expect(bundle).toMatchObject({ formatVersion: 1, edition: 'single-user', build: 'test' });
    expect(bundle.runtimes).toEqual([PYODIDE]);
    expect(bundle.dagboards.map(({ id }) => id)).toEqual(['A/B', 'Market Movers']);
    expect(bundle.dagboards[1]).toEqual(CONTENTS.dagboards[0]);
    expect(bundle.dagboards[0]).toEqual({ ...CONTENTS.dagboards[1] });
    expect(bundle.functions).toEqual(CONTENTS.functions);
    expect(bundle.data.map(({ path, bytes }) => [path, [...bytes]])).toEqual([['b.bin', [0, 255]], ['prices/aapl.csv', [...CONTENTS.data[0].bytes]]]);
    expect(bundle.settings).toEqual({});
    expect(readBundle(writeBundle({ ...CONTENTS, settings: SETTINGS })).settings).toEqual(SETTINGS);
  });

  it('leaves out a setting of a type it doesn\'t know, as a later app may write', () => {
    const bytes = edited(writeBundle({ ...CONTENTS, settings: SETTINGS }), (entries) => {
      const manifest = json(entries.get('manifest.json')!) as { settings: object[] };
      manifest.settings.push({ type: 'mq.settings.Tutorials', id: 'studio.settings', file: 'settings/tutorials.json' });
      entries.set('manifest.json', text(manifest));
    });
    expect(readBundle(bytes).settings).toEqual(SETTINGS);
  });

  it('takes ids from inside the files, never from their names', () => {
    const bytes = edited(writeBundle(CONTENTS), (entries) => {
      const manifest = json(entries.get('manifest.json')!) as { dagboards: { file: string }[] };
      entries.set('dagboards/renamed.json', entries.get('dagboards/A%2FB.json')!);
      entries.delete('dagboards/A%2FB.json');
      manifest.dagboards[0].file = 'dagboards/renamed.json';
      entries.set('manifest.json', text(manifest));
    });
    expect(readBundle(bytes).dagboards.map(({ id }) => id)).toEqual(['A/B', 'Market Movers']);
  });

  it('ignores files outside its folders, and reads a manifest without the optional lists', () => {
    const bytes = edited(writeBundle(CONTENTS), (entries) => {
      entries.set('README.txt', text('hello'));
      entries.set('__MACOSX/._manifest.json', new Uint8Array([1]));
    });
    expect(readBundle(bytes).dagboards).toHaveLength(2);
    const bare = zip(new Map([['manifest.json', text({ formatVersion: 1, edition: 'single-user', build: 'b' })]]));
    expect(readBundle(bare)).toEqual({
      formatVersion: 1, edition: 'single-user', build: 'b', runtimes: [], dagboards: [], functions: [], data: [], settings: {},
    });
  });

  it('peeks at the header of any version, without reading the rest', () => {
    const newer = zip(new Map([['manifest.json', text({ formatVersion: 2, edition: 'single-user', build: 'next', dagboards: 'changed' })]]));
    expect(peekBundle(newer)).toEqual({ formatVersion: 2, edition: 'single-user', build: 'next' });
    expect(rejection(() => readBundle(newer))).toMatchObject({
      code: Code.FAILED_PRECONDITION, message: 'the bundle has format version 2, and this app reads up to 1',
    });
  });

  it('refuses a malformed zip, manifest or file with INVALID_ARGUMENT', () => {
    const good = writeBundle({ ...CONTENTS, settings: SETTINGS });
    const manifest = json(files(good)['manifest.json']) as Record<string, unknown> & {
      dagboards: Record<string, unknown>[]; functions: Record<string, unknown>[]; settings: Record<string, unknown>[];
    };
    const withManifest = (change: (m: typeof manifest) => unknown) =>
      edited(good, (entries) => entries.set('manifest.json', text(change(structuredClone(manifest)) ?? null)));
    const cases: [string, Uint8Array, RegExp][] = [
      ['not a zip', new TextEncoder().encode('not a zip'), /isn't a zip/],
      ['a truncated zip', good.subarray(0, good.length - 30), /isn't a zip/],
      ['no manifest', edited(good, (entries) => entries.delete('manifest.json')), /no pyproject\.toml at its top, .* nor the manifest\.json of an older bundle/],
      ['a manifest that isn\'t JSON', edited(good, (entries) => entries.set('manifest.json', new TextEncoder().encode('{'))), /manifest\.json isn't JSON/],
      ['a manifest that isn\'t an object', withManifest(() => [1]), /must be a JSON object/],
      ['no format version', withManifest((m) => ({ ...m, formatVersion: undefined })), /formatVersion/],
      ['a format version that isn\'t a whole number', withManifest((m) => ({ ...m, formatVersion: 1.5 })), /formatVersion/],
      ['no build', withManifest((m) => ({ ...m, build: 7 })), /build must be a string/],
      ['a missing file', edited(good, (entries) => entries.delete('dagboards/A%2FB.json')), /no dagboards\/A%2FB\.json/],
      ['a file outside its folder', withManifest((m) => { m.dagboards[0].file = 'functions/_private%2Fup.json'; return m; }), /isn't a dagboards\/\*\.json file/],
      ['a file named twice', withManifest((m) => { m.dagboards[1].file = m.dagboards[0].file; return m; }), /named twice/],
      ['a file holding another id', withManifest((m) => { m.dagboards[0].id = 'C'; return m; }), /holds "A\/B", and the manifest names it as "C"/],
      ['two dagboards with one id', withManifest((m) => { m.dagboards.push({ ...m.dagboards[0], file: 'dagboards/x.json' }); return m; }), /a second dagboard "A\/B"/],
      ['a dagboard that isn\'t one', edited(good, (entries) => entries.set('dagboards/A%2FB.json', text({ id: 'A/B', dagboard: { tabs: 'x' } }))), /dagboards\/A%2FB\.json: dagboard/],
      ['bad search metadata', withManifest((m) => { m.dagboards[0].searchMetadata = { singleValue: { a: 1 } }; return m; }), /singleValue\.a must be a string/],
      ['a brick outside _private/ and _root.lib/', withManifest((m) => { m.functions[0].id = 'test.shared/up'; return m; }), /isn't a brick id/],
      ['a library brick', withManifest((m) => { m.functions[0].id = '_root.lib/examples/up'; return m; }), /built-in bricks/],
      ['a data path outside data/', edited(good, (entries) => entries.set('data/../x', new Uint8Array())), /isn't a path inside data\//],
      ['settings that aren\'t a list', withManifest((m) => ({ ...m, settings: {} })), /settings must be a list/],
      ['a setting without a type', withManifest((m) => { delete m.settings[0].type; return m; }), /settings\[0\]: type must be a string/],
      ['a missing settings file', edited(good, (entries) => entries.delete('settings/user.json')), /no settings\/user\.json/],
      ['a settings file outside settings/', withManifest((m) => { m.settings[1].file = 'data/user.json'; return m; }), /isn't a settings\/\*\.json file/],
      ['a settings file holding another id', withManifest((m) => { m.settings[1].id = 'other'; return m; }), /holds "studio.settings", and the manifest names it as "other"/],
      ['two settings of one type', withManifest((m) => {
        m.settings.push({ ...m.settings[1], file: 'settings/again.json' });
        return m;
      }), /a second setting "mq.settings.UserSettings"/],
      ['user settings that aren\'t any', edited(good, (entries) => entries.set('settings/user.json', text({ id: 'studio.settings', userSettings: { favourites: 'a' } }))), /settings\/user\.json: userSettings/],
    ];
    for (const [what, bytes, message] of cases) {
      const err = rejection(() => readBundle(bytes));
      expect({ what, code: err.code }).toEqual({ what, code: Code.INVALID_ARGUMENT });
      expect(err.message, what).toMatch(message);
    }
  });
});
