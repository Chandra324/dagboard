// The widgets a bundle carries, each as its files in `widgets/<type>/`, which
// an import packs again: the lock's pins, a whole workspace's export and a backup's restore, an
// export of chosen dagboards with the widgets they use, the preview, conflicts both ways, a package
// whose widget's type another widget has, an earlier export's package files in
// `.dagboard/widgets/`, read as its lock pins them, a bundle from outside, listed untrusted with its
// files and installed once the user trusts it, and the sources packages may come from, which
// no bundle carries. A package from a source is pinned in the lock by its files, with its reference
// there. The workspace's own widgets go the same way. A dagboard's source records
// the files of the widgets it uses, which the lock rule checks as it checks its bricks' code.

import type { JsonObject } from '@bufbuild/protobuf';
import type { BundleOrigin } from '@microquant/contracts/bundles';
import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  NPM_REGISTRY, npmRef, packageFileName, sha256Hex, widgetFileSha256s, widgetFilesSha256, widgetFolderFiles, writePackageFile, type PackageProvenance,
  type WidgetDraft, type WidgetPin,
} from '@microquant/contracts/widget-packages';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { describe, expect, it } from 'vitest';
import { unzip, zip } from '../../src/bundles/files.ts';
import { fromTopFolder, LOCK, lockFile, readLock } from '../../src/bundles/repo.ts';
import { REPO_SOURCES, SOURCES } from '../../src/bundles/sources.ts';
import { InstalledWidgets, PackageSources } from '../../src/widgets/index.ts';
import { DAGBOARD, workspace, type Workspace } from './fixtures.ts';

const NOW = new Date('2026-10-20T15:00:00.000Z');

const candlestick = (name = '@acme/candlestick', version = '1.2.0'): WidgetPackage => ({
  manifest: {
    manifestVersion: 1,
    name,
    version,
    license: 'MIT',
    repository: 'https://github.com/acme/candlestick',
    script: 'widget.js',
    widget: {
      kind: 'visualization',
      subType: 'Candlestick',
      icon: 'tabler:chart-candle',
      inputs: [{ name: '', type: 'float', container: 'series' }],
      outputs: [],
      settings: [],
      layout: { col: 0, row: 0, w: 6, h: 4 },
    },
  },
  script: 'draw()',
});

const SYMBOL: WidgetPackage = {
  manifest: {
    manifestVersion: 1,
    name: '@acme/symbol',
    version: '1.0.0',
    license: 'Apache-2.0',
    repository: 'https://github.com/acme/symbol',
    script: 'widget.js',
    widget: {
      kind: 'input',
      subType: 'Symbol Input',
      icon: 'tabler:typography',
      inputs: [],
      outputs: [{ name: '', type: 'str', container: 'scalar' }],
      settings: [],
    },
  },
  script: 'ask()',
};

/** A dagboard whose input panel has a widget of each type, each on a widget node of its own. */
const dagboardWith = (...types: string[]): JsonObject => ({
  '@type': DAGBOARD,
  dag: {
    nodes: Object.fromEntries(types.map((_, i) => [String(i + 1), { widget: { outputs: [{ name: '', spec: { dataType: { scalar: 'STRING' } } }] } }])),
  },
  inputPanel: { inputWidgets: types.map((widgetSubtype, i) => ({ widget: { id: i + 1, widgetSubtype } })) },
  tabs: [{ name: 'Main' }],
});

/** A workspace, with its installed packages, on the test's clock. */
function setup(): Workspace & { widgets: InstalledWidgets } {
  const ws = workspace({ now: () => NOW });
  return { ...ws, widgets: new InstalledWidgets({ store: ws.store, now: () => NOW }) };
}

/** Installs a package as the user does, from its own file. */
async function install(ws: { widgets: InstalledWidgets }, pkg: WidgetPackage): Promise<Uint8Array> {
  const file = await writePackageFile(pkg);
  await ws.widgets.install(file, packageFileName(pkg.manifest));
  return file;
}

const pinOf = async (pkg: WidgetPackage): Promise<WidgetPin> => ({
  name: pkg.manifest.name, version: pkg.manifest.version, sha256: await sha256Hex(await writePackageFile(pkg)),
});

const lockOf = (bytes: Uint8Array) => readLock(unzip(bytes).get(LOCK)!);

// A bundle's widgets' files, and a package's, sorted
const widgetFiles = (bytes: Uint8Array) => [...unzip(bytes).keys()].filter((path) => path.startsWith('widgets/') || path.startsWith('.dagboard/widgets/')).sort();
const filesOf = (...packages: WidgetPackage[]) => packages.flatMap((pkg) => [...widgetFolderFiles(pkg).keys()]).sort();

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

// A bundle's files, changed by `edit`, zipped again
function edited(bytes: Uint8Array, edit: (files: Map<string, Uint8Array>) => void): Uint8Array {
  const files = unzip(bytes);
  edit(files);
  return zip(files);
}

describe("the lock's pins", () => {
  it('are by name, only when the repo carries packages, and must each name a version and a SHA-256 in lower-case hex', async () => {
    const empty = JSON.parse(new TextDecoder().decode(lockFile({ libraries: [], runtimes: [] }))) as object;
    expect(empty).not.toHaveProperty('widgets');
    const pins = [await pinOf(SYMBOL), await pinOf(candlestick())];
    const lock = lockFile({ libraries: [], runtimes: [], widgets: pins });
    expect(readLock(lock).widgets!.map(({ name }) => name)).toEqual(['@acme/candlestick', '@acme/symbol']);
    expect(() => lockFile({ libraries: [], runtimes: [], widgets: [pins[0]!, pins[0]!] })).toThrow('two widget packages');

    const withPin = (pin: unknown) => new TextEncoder().encode(JSON.stringify({ format: 2, libraries: [], runtimes: [], widgets: [pin] }));
    for (const pin of [{ name: 'x', version: '1.0.0' }, { name: 'x', version: '1.0.0', sha256: 'AB'.repeat(32) }, 'x']) {
      expect(() => readLock(withPin(pin))).toThrow('widgets[0]');
    }
  });

  it("keep each package's reference at the source it came from, which must name its package and version", async () => {
    const [symbol, candle] = [await pinOf(SYMBOL), await pinOf(candlestick())];
    const lock = lockFile({ libraries: [], runtimes: [], widgets: [symbol, { ...candle, ref: 'npm:@acme/candlestick@1.2.0' }] });
    expect(readLock(lock).widgets).toEqual([{ ...candle, ref: 'npm:@acme/candlestick@1.2.0' }, symbol]);
    for (const ref of ['npm:@acme/candlestick@1.0.0', 'npm:@acme/other@1.2.0', '@acme/candlestick@1.2.0']) {
      expect(() => lockFile({ libraries: [], runtimes: [], widgets: [{ ...candle, ref }] })).toThrow('names another package or version');
    }

    const withPin = (pin: object) => new TextEncoder().encode(JSON.stringify({ format: 2, libraries: [], runtimes: [], widgets: [pin] }));
    for (const ref of ['npm:@acme/candlestick@1.0.0', 'npm:@acme/candlestick@^1.2.0', 'jsr:@acme/candlestick@1.2.0', 1, null]) {
      expect(() => readLock(withPin({ ...candle, ref }))).toThrow(`widgets[0]'s "ref" must be its package's reference, npm:@acme/candlestick@1.2.0`);
    }
  });
});

describe("a package's reference at the source it came from", () => {
  const PROVENANCE: PackageProvenance = { repository: 'https://github.com/acme/candlestick', commit: 'a'.repeat(40) };

  /** Installs a package as Install from npm does, with its reference, registry and provenance. */
  async function fromNpm(ws: { widgets: InstalledWidgets }, pkg: WidgetPackage): Promise<Uint8Array> {
    const file = await writePackageFile(pkg);
    const { name, version } = pkg.manifest;
    await ws.widgets.install(file, `registry.npmjs.org/${name}`, { name, version, ref: npmRef({ name, version }), registry: NPM_REGISTRY, provenance: PROVENANCE });
    return file;
  }

  it('goes in the lock, and a restore installs the package with it, without the registry and provenance only a check on the device gives', async () => {
    const ws = setup();
    const file = await fromNpm(ws, candlestick());
    await install(ws, SYMBOL);
    const bytes = await ws.bundles.export();
    // By its files, as its folder has them, which every device and browser hashes alike
    expect(lockOf(bytes).widgets).toEqual([
      { name: '@acme/candlestick', version: '1.2.0', sha256: await widgetFilesSha256(candlestick()), ref: 'npm:@acme/candlestick@1.2.0' },
    ]);

    const restored = setup();
    await restored.bundles.import(bytes, 'replace');
    expect((await restored.widgets.list()).map(({ record }) => record)).toEqual([
      { ...(await pinOf(candlestick())), size: file.length, source: 'widgets/Candlestick/', installed: NOW.toISOString(), ref: 'npm:@acme/candlestick@1.2.0' },
      expect.not.objectContaining({ ref: expect.anything() }),
    ]);
    expect(Buffer.compare(await restored.bundles.export(), bytes)).toBe(0);
  });

  it("is left out of the lock, with its pin, when the record's names another package or version", async () => {
    const ws = setup();
    await fromNpm(ws, candlestick());
    const { object } = await ws.store.get('google.protobuf.Struct', 'widget/@acme/candlestick');
    await ws.store.save({ type: 'google.protobuf.Struct', id: 'widget/@acme/candlestick', object: { ...object!, ref: 'npm:@acme/candlestick@1.0.0' } });
    const bytes = await ws.bundles.export();
    expect(lockOf(bytes)).not.toHaveProperty('widgets');
    expect(widgetFiles(bytes)).toEqual(filesOf(candlestick()));
  });

  it("is given to a widget whose files are the ones its lock pins, and not to one whose files changed since", async () => {
    const ws = setup();
    await fromNpm(ws, candlestick());
    const bytes = await ws.bundles.export();
    const changed = edited(bytes, (files) => files.set('widgets/Candlestick/widget.js', new TextEncoder().encode('draw(1)')));
    for (const [bundle, ref] of [[bytes, 'npm:@acme/candlestick@1.2.0'], [changed, undefined]] as const) {
      const restored = setup();
      await restored.bundles.import(bundle, 'replace');
      expect((await restored.widgets.get('Candlestick')).record.ref).toBe(ref);
    }
  });
});

describe('a whole workspace', () => {
  it("exports every package that passes its check, pinned in its lock, which a backup's restore installs, byte for byte again", async () => {
    const ws = setup();
    const file = await install(ws, candlestick());
    await install(ws, SYMBOL);
    const bytes = await ws.bundles.export();
    const files = unzip(bytes);
    expect(widgetFiles(bytes)).toEqual(filesOf(candlestick(), SYMBOL));
    expect(new TextDecoder().decode(files.get('widgets/Candlestick/widget.js'))).toBe('draw()');
    // Neither came from a source, so the lock pins neither
    expect(lockOf(bytes)).not.toHaveProperty('widgets');

    const restored = setup();
    const preview = await restored.bundles.preview(bytes);
    expect(preview.backup).toBe(true);
    expect(preview.widgets).toEqual([
      { ...(await pinOf(candlestick())), license: 'MIT', repository: 'https://github.com/acme/candlestick', kind: 'visualization', subType: 'Candlestick', exists: false },
      { ...(await pinOf(SYMBOL)), license: 'Apache-2.0', repository: 'https://github.com/acme/symbol', kind: 'input', subType: 'Symbol Input', exists: false },
    ]);
    const answer = await restored.bundles.import(bytes, 'skip');
    expect(answer.imported.widgets).toEqual(['@acme/candlestick', '@acme/symbol']);
    expect(answer.skipped.widgets).toEqual([]);
    const listed = await restored.widgets.list();
    expect(listed.map(({ record, pkg }) => [record, pkg?.manifest.name])).toEqual([
      [{ ...(await pinOf(candlestick())), size: file.length, source: 'widgets/Candlestick/', installed: NOW.toISOString() }, '@acme/candlestick'],
      [expect.objectContaining({ name: '@acme/symbol', source: 'widgets/Symbol Input/' }), '@acme/symbol'],
    ]);
    expect(Buffer.compare(await restored.bundles.export(), bytes)).toBe(0);
  });

  it('leaves out a package whose file no longer passes its check', async () => {
    const ws = setup();
    await install(ws, candlestick());
    await install(ws, SYMBOL);
    const { object } = await ws.store.get('google.protobuf.Struct', 'widget/@acme/symbol');
    await ws.store.save({ type: 'google.protobuf.Struct', id: 'widget/@acme/symbol', object: { ...object!, sha256: '0'.repeat(64) } });
    expect(widgetFiles(await ws.bundles.export())).toEqual(filesOf(candlestick()));
  });

  it("leaves out the sources the user lets packages come from, and a backup's restore keeps the workspace's own", async () => {
    const ws = setup();
    await install(ws, candlestick());
    const bytes = await ws.bundles.export();
    await new PackageSources({ store: ws.store, now: () => NOW }).add({ kind: 'npm', url: NPM_REGISTRY });
    expect(Buffer.compare(await ws.bundles.export(), bytes)).toBe(0);

    const restored = setup();
    const sources = new PackageSources({ store: restored.store, now: () => NOW });
    await sources.add({ kind: 'npm', url: NPM_REGISTRY });
    await restored.bundles.import(bytes, 'replace');
    expect(await sources.list()).toEqual([{ kind: 'npm', url: NPM_REGISTRY, added: NOW.toISOString() }]);
  });

  it('carries none when none is installed, and its preview and import say nothing of them', async () => {
    const ws = setup();
    await ws.store.save({ type: DAGBOARD, id: 'D', object: dagboardWith('Text Input') });
    const bytes = await ws.bundles.export();
    expect(lockOf(bytes)).not.toHaveProperty('widgets');
    expect(await setup().bundles.preview(bytes)).not.toHaveProperty('widgets');
    const { imported, skipped } = await setup().bundles.import(bytes, 'skip');
    expect(imported).not.toHaveProperty('widgets');
    expect(skipped).not.toHaveProperty('widgets');
  });
});

describe('an export of chosen dagboards', () => {
  it('carries the packages of the widgets they use, and only those', async () => {
    const ws = setup();
    await install(ws, candlestick());
    await install(ws, SYMBOL);
    await ws.store.save({ type: DAGBOARD, id: 'Prices', object: dagboardWith('Candlestick', 'Text Input') });
    await ws.store.save({ type: DAGBOARD, id: 'Plain', object: dagboardWith('Text Input') });
    expect(widgetFiles(await ws.bundles.export(['Prices']))).toEqual(filesOf(candlestick()));
    expect(widgetFiles(await ws.bundles.export(['Plain']))).toEqual([]);
  });
});

describe('importing packages', () => {
  // A backup with candlestick 1.2.0 and the symbol input
  async function backup(): Promise<Uint8Array> {
    const ws = setup();
    await install(ws, candlestick());
    await install(ws, SYMBOL);
    return ws.bundles.export();
  }

  it('replaces or skips a package of a name installed already, at whatever version, as conflicts says', async () => {
    const bytes = await backup();
    const skipping = setup();
    await install(skipping, candlestick('@acme/candlestick', '1.0.0'));
    expect((await skipping.bundles.preview(bytes)).widgets!.map(({ name, exists }) => [name, exists])).toEqual([
      ['@acme/candlestick', true], ['@acme/symbol', false],
    ]);
    const skipped = await skipping.bundles.import(bytes, 'skip');
    expect([skipped.imported.widgets, skipped.skipped.widgets]).toEqual([['@acme/symbol'], ['@acme/candlestick']]);
    expect((await skipping.widgets.list()).map(({ record }) => [record.name, record.version])).toEqual([
      ['@acme/candlestick', '1.0.0'], ['@acme/symbol', '1.0.0'],
    ]);

    const replacing = setup();
    await install(replacing, candlestick('@acme/candlestick', '1.0.0'));
    const replaced = await replacing.bundles.import(bytes, 'replace');
    expect([replaced.imported.widgets, replaced.skipped.widgets]).toEqual([['@acme/candlestick', '@acme/symbol'], []]);
    expect((await replacing.widgets.list()).map(({ record }) => [record.name, record.version])).toEqual([
      ['@acme/candlestick', '1.2.0'], ['@acme/symbol', '1.0.0'],
    ]);
  });

  it("leaves out a package whose widget's type another package installed has, and says why in the preview", async () => {
    const bytes = await backup();
    const target = setup();
    await install(target, candlestick('@other/candle', '3.0.0'));
    const refused = (await target.bundles.preview(bytes)).widgets!.find(({ name }) => name === '@acme/candlestick')!;
    expect(refused).toMatchObject({ exists: false, refused: "its widget's type, Candlestick, is @other/candle's, which is installed" });
    const answer = await target.bundles.import(bytes, 'replace');
    expect([answer.imported.widgets, answer.skipped.widgets]).toEqual([['@acme/symbol'], ['@acme/candlestick']]);
    expect((await target.widgets.list()).map(({ record }) => record.name)).toEqual(['@acme/symbol', '@other/candle']);
  });

  it("keeps an installed package's widget type taken when it keeps that package, and frees it when it replaces it", async () => {
    const bytes = await backup();
    // An earlier @acme/symbol, which drew candlesticks
    const target = setup();
    await install(target, candlestick('@acme/symbol', '0.9.0'));
    const skipped = await target.bundles.import(bytes, 'skip');
    expect([skipped.imported.widgets, skipped.skipped.widgets]).toEqual([[], ['@acme/candlestick', '@acme/symbol']]);
    expect((await target.widgets.list()).map(({ record }) => [record.name, record.version])).toEqual([['@acme/symbol', '0.9.0']]);

    const replaced = await target.bundles.import(bytes, 'replace');
    expect([replaced.imported.widgets, replaced.skipped.widgets]).toEqual([['@acme/candlestick', '@acme/symbol'], []]);
    expect((await target.widgets.list()).map(({ record }) => [record.name, record.version])).toEqual([
      ['@acme/candlestick', '1.2.0'], ['@acme/symbol', '1.0.0'],
    ]);
  });

  // A backup as an earlier release exported it, with the symbol input as its package file, which its lock pins
  async function earlier(): Promise<Uint8Array> {
    const file = await writePackageFile(SYMBOL);
    const pin = { ...(await pinOf(SYMBOL)), ref: 'npm:@acme/symbol@1.0.0' };
    return edited(await backup(), (files) => {
      filesOf(SYMBOL).forEach((path) => files.delete(path));
      files.set('.dagboard/widgets/@acme/symbol.tgz', file);
      const { edition, libraries, runtimes } = readLock(files.get(LOCK)!);
      files.set(LOCK, lockFile({ libraries, runtimes, widgets: [pin] }, edition, true));
    });
  }

  it("reads an earlier export's package files, as its lock pins them, with their references", async () => {
    const target = setup();
    expect((await target.bundles.import(await earlier(), 'replace')).imported.widgets).toEqual(['@acme/candlestick', '@acme/symbol']);
    expect((await target.widgets.get('Symbol Input')).record).toMatchObject({ source: '.dagboard/widgets/@acme/symbol.tgz', ref: 'npm:@acme/symbol@1.0.0' });
    // Exported again, it's in its folder
    expect(widgetFiles(await target.bundles.export())).toEqual(filesOf(candlestick(), SYMBOL));
  });

  it("refuses an earlier export whose package file isn't the one its lock pins, writing nothing", async () => {
    const target = setup();
    const other = await writePackageFile({ ...SYMBOL, script: 'steal()' });
    const changed = edited(await earlier(), (files) => files.set('.dagboard/widgets/@acme/symbol.tgz', other));
    const err = await rejection(target.bundles.preview(changed));
    expect(err.code).toBe(Code.INVALID_ARGUMENT);
    expect(err.message).toContain('.dagboard/widgets/@acme/symbol.tgz');
    expect(err.message).toContain('SHA-256');
    expect(await target.widgets.list()).toEqual([]);
  });
});

describe('a bundle from outside', () => {
  it('lists its packages untrusted, writing nothing, and installs them once the user trusts it, from its file', async () => {
    const author = setup();
    await install(author, candlestick());
    await author.store.save({ type: DAGBOARD, id: 'Prices', object: dagboardWith('Candlestick') });
    const bytes = await author.bundles.export(['Prices']);

    const target = setup();
    const untrusted = await target.bundles.import(bytes, 'skip', { untrusted: true });
    expect(untrusted.imported.widgets).toEqual(['@acme/candlestick']);
    expect(untrusted.untrusted!.widgets).toEqual([
      { ...(await pinOf(candlestick())), license: 'MIT', repository: 'https://github.com/acme/candlestick', kind: 'visualization', subType: 'Candlestick', exists: false },
    ]);
    // Its files to read, as a widget's folder holds them
    expect(untrusted.untrusted!.files.filter(({ kind }) => kind === 'widget')).toEqual([
      { path: 'widgets/Candlestick/widget.js', kind: 'widget', id: '@acme/candlestick', text: 'draw()' },
      { path: 'widgets/Candlestick/widget.json', kind: 'widget', id: '@acme/candlestick', text: `${JSON.stringify(candlestick().manifest, null, 2)}\n` },
    ]);
    expect(await target.widgets.list()).toEqual([]);

    const trusted = await target.bundles.import(bytes, 'skip', { source: 'prices.zip' });
    expect(trusted).not.toHaveProperty('untrusted');
    expect((await target.widgets.list()).map(({ record, pkg }) => [record.name, record.source, pkg !== undefined])).toEqual([
      ['@acme/candlestick', 'prices.zip', true],
    ]);
  });

  it("installs them with the name of the source the user added, a repo's host and path", async () => {
    const author = setup();
    await install(author, candlestick());
    await author.store.save({ type: DAGBOARD, id: 'Prices', object: dagboardWith('Candlestick') });
    const bytes = await author.bundles.export(['Prices']);

    const target = setup();
    await target.bundles.import(bytes, 'skip', { source: { kind: 'git', repo: { host: 'github.com', path: 'acme/prices' }, ref: 'main', commit: 'a'.repeat(40) } });
    expect((await target.widgets.list()).map(({ record }) => [record.name, record.source])).toEqual([['@acme/candlestick', 'github.com/acme/prices']]);
  });
});

describe("the lock rule for a widget's files", () => {
  // An author's export of the dagboard `id`, which draws a Candlestick with `pkg`
  async function prices(id: string, pkg: WidgetPackage): Promise<Uint8Array> {
    const author = setup();
    await install(author, pkg);
    await author.store.save({ type: DAGBOARD, id, object: dagboardWith('Candlestick') });
    return author.bundles.export([id]);
  }
  const theirs: WidgetPackage = { ...candlestick('@acme/candlestick', '2.0.0'), script: 'theirs()' };

  it("records the files of the widgets a dagboard uses, and opens it untrusted again once another import changes them, never for the user's own", async () => {
    let now = NOW;
    const ws = workspace({ now: () => now });
    const target = { ...ws, widgets: new InstalledWidgets({ store: ws.store, now: () => now }) };
    await target.bundles.import(await prices('Prices', candlestick()), 'replace', { source: 'prices.zip' });
    const trusted = await widgetFilesSha256(candlestick());
    expect(await target.bundles.source('Prices')).toEqual({
      dagboard: 'Prices', file: 'prices.zip', trusted: NOW.toISOString(), bricks: {}, changed: [], widgets: { Candlestick: trusted },
    });
    // The user's own version
    await install(target, { ...candlestick('@acme/candlestick', '1.2.1'), script: 'mine()' });
    expect(await target.bundles.source('Prices')).not.toHaveProperty('changedWidgets');
    // Another source's
    await target.bundles.import(await prices('Theirs', theirs), 'replace', { source: 'theirs.zip' });
    expect(await target.bundles.source('Prices')).toMatchObject({
      widgets: { Candlestick: trusted }, changedWidgets: ['Candlestick'], changedWidgetFiles: ['widgets/Candlestick/widget.js', 'widgets/Candlestick/widget.json'],
    });
    expect(await target.bundles.source('Theirs')).not.toHaveProperty('changedWidgets');
    expect((await target.bundles.listSources()).map(({ dagboard, changedWidgets }) => [dagboard, changedWidgets])).toEqual([
      ['Prices', ['Candlestick']], ['Theirs', undefined],
    ]);
    // Trusted again, as it is
    now = new Date('2026-10-21T09:00:00.000Z');
    const again = await target.bundles.trust('Prices');
    expect(again).toEqual({
      dagboard: 'Prices', file: 'prices.zip', trusted: now.toISOString(), bricks: {}, changed: [], widgets: { Candlestick: await widgetFilesSha256(theirs) },
    });
    expect(await target.bundles.source('Prices')).toEqual(again);
  });

  it("records nothing for a dagboard that uses no installed widget, nor for one trusted before, which changes don't lock", async () => {
    const target = setup();
    await target.store.save({ type: DAGBOARD, id: 'Plain', object: dagboardWith('Text Input') });
    await target.bundles.import(await target.bundles.export(['Plain']), 'replace', { source: 'plain.zip' });
    expect(await target.bundles.source('Plain')).not.toHaveProperty('widgets');

    await target.bundles.import(await prices('Prices', candlestick()), 'replace', { source: 'prices.zip' });
    // As a record from before has it, with no widgets
    const { object } = await target.store.get(SOURCES.type, SOURCES.id);
    delete (object as { dagboards: Record<string, { widgets?: unknown }> }).dagboards.Prices!.widgets;
    await target.store.save({ type: SOURCES.type, id: SOURCES.id, object: object! });
    await target.bundles.import(await prices('Theirs', theirs), 'replace', { source: 'theirs.zip' });
    expect(await target.bundles.source('Prices')).not.toHaveProperty('changedWidgets');
  });

  it('say which of its files another import changed, or all of them for a record from before that has none', async () => {
    const target = setup();
    await target.bundles.import(await prices('Prices', candlestick()), 'replace', { source: 'prices.zip' });
    await target.bundles.import(await prices('Theirs', { ...candlestick(), script: 'theirs()' }), 'replace', { source: 'theirs.zip' });
    expect(await target.bundles.source('Prices')).toMatchObject({ changedWidgets: ['Candlestick'], changedWidgetFiles: ['widgets/Candlestick/widget.js'] });
    // As an older release's record has it, with the widget's hash and not its files'
    const { object } = await target.store.get(SOURCES.type, SOURCES.id);
    delete (object as { dagboards: Record<string, { widgetFiles?: unknown }> }).dagboards.Prices!.widgetFiles;
    await target.store.save({ type: SOURCES.type, id: SOURCES.id, object: object! });
    expect(await target.bundles.source('Prices')).toMatchObject({
      changedWidgets: ['Candlestick'], changedWidgetFiles: ['widgets/Candlestick/widget.js', 'widgets/Candlestick/widget.json'],
    });
  });

  it("are recorded as an update installs the source's new version", async () => {
    const author = setup();
    await install(author, candlestick());
    await author.store.save({ type: DAGBOARD, id: 'Prices', object: dagboardWith('Candlestick') });
    const repo = async () => zip(fromTopFolder(unzip(await author.bundles.exportRepo())));
    const at = (commit: string): BundleOrigin => ({ kind: 'git', repo: { host: 'github.com', path: 'acme/prices' }, ref: 'main', commit: commit.repeat(40) });
    const target = setup();
    await target.bundles.import(await repo(), 'replace', { source: at('1') });
    await install(author, theirs);
    await target.bundles.update(['Prices'], await repo(), at('2'));
    const updated = await target.bundles.source('Prices');
    expect(updated).toMatchObject({ origin: at('2'), widgets: { Candlestick: await widgetFilesSha256(theirs) } });
    expect(updated).not.toHaveProperty('changedWidgets');
  });

  it('go in sources.json with the workspace, as a backup restores them', async () => {
    const target = setup();
    await target.bundles.import(await prices('Prices', candlestick()), 'replace', { source: 'prices.zip' });
    const backup = await target.bundles.export();
    const { widgets, widgetFiles } = JSON.parse(new TextDecoder().decode(unzip(backup).get(REPO_SOURCES))).dagboards.Prices;
    expect(widgets).toEqual({ Candlestick: await widgetFilesSha256(candlestick()) });
    expect(widgetFiles).toEqual({ Candlestick: await widgetFileSha256s(candlestick()) });
    const restored = setup();
    await restored.bundles.import(backup, 'replace');
    expect(await restored.bundles.source('Prices')).toEqual(await target.bundles.source('Prices'));
  });
});

describe("the workspace's own widgets", () => {
  const draft: WidgetDraft = {
    kind: 'visualization',
    type: 'Sales Bars',
    description: 'Bars.',
    inputs: [{ name: '', type: 'float', container: 'series' }],
    outputs: [],
    settings: [],
    script: 'connect(() => {});\n',
    stylesheet: 'svg { width: 100%; }\n',
  };
  const FILES = ['widgets/Sales Bars/widget.css', 'widgets/Sales Bars/widget.js', 'widgets/Sales Bars/widget.json'];
  const ownFiles = (bytes: Uint8Array) => [...unzip(bytes).keys()].filter((path) => path.startsWith('widgets/')).sort();

  it("go as their files in their type's folder, unpinned, which a backup's restore installs as its own, byte for byte again", async () => {
    const ws = setup();
    const { widget } = await ws.widgets.create(draft);
    await install(ws, candlestick());
    const bytes = await ws.bundles.export();
    const files = unzip(bytes);
    expect(ownFiles(bytes)).toEqual([...filesOf(candlestick()), ...FILES].sort());
    expect(new TextDecoder().decode(files.get('widgets/Sales Bars/widget.json'))).toBe(`${JSON.stringify(widget.pkg!.manifest, null, 2)}\n`);
    expect(new TextDecoder().decode(files.get('widgets/Sales Bars/widget.js'))).toBe(draft.script);
    expect(lockOf(bytes)).not.toHaveProperty('widgets');

    const restored = setup();
    expect((await restored.bundles.preview(bytes)).widgets!.map(({ name, subType }) => [name, subType])).toEqual([
      ['@acme/candlestick', 'Candlestick'], ['@workspace/sales-bars', 'Sales Bars'],
    ]);
    expect((await restored.bundles.import(bytes, 'skip')).imported.widgets).toEqual(['@acme/candlestick', '@workspace/sales-bars']);
    const [, own] = await restored.widgets.list();
    expect(own).toEqual(widget);
    expect(Buffer.compare(await restored.bundles.export(), bytes)).toBe(0);
    // And the assistant changes it in place, as the workspace's own
    expect((await restored.widgets.create({ ...draft, description: 'Taller bars.' })).widget.record).toMatchObject({ name: '@workspace/sales-bars', version: '1.0.1' });
  });

  it('take the files as the repo has them, so an edit to its script is the package installed', async () => {
    const ws = setup();
    await ws.widgets.create(draft);
    const bytes = edited(await ws.bundles.export(), (files) => files.set('widgets/Sales Bars/widget.js', new TextEncoder().encode('connect(() => 1);\n')));
    const restored = setup();
    await restored.bundles.import(bytes, 'replace');
    expect((await restored.widgets.get('Sales Bars')).pkg!.script).toBe('connect(() => 1);\n');
  });

  it("install as outside widgets from someone else's source, which the assistant doesn't change in place", async () => {
    const author = setup();
    await author.widgets.create(draft);
    await author.store.save({ type: DAGBOARD, id: 'Sales', object: dagboardWith('Sales Bars') });
    const target = setup();
    await target.bundles.import(await author.bundles.export(['Sales']), 'replace', { source: 'sales.zip' });
    const { record } = await target.widgets.get('Sales Bars');
    expect(record).toMatchObject({ name: '@workspace/sales-bars', source: 'sales.zip' });
    expect(record).not.toHaveProperty('own');
    expect((await rejection(target.widgets.create({ ...draft, description: 'Taller bars.' }))).code).toBe(Code.ALREADY_EXISTS);
  });

  it("go with an export of chosen dagboards that use them", async () => {
    const ws = setup();
    await ws.widgets.create(draft);
    await ws.store.save({ type: DAGBOARD, id: 'Sales', object: dagboardWith('Sales Bars') });
    await ws.store.save({ type: DAGBOARD, id: 'Plain', object: dagboardWith('Text Input') });
    expect(ownFiles(await ws.bundles.export(['Sales']))).toEqual(FILES);
    expect(ownFiles(await ws.bundles.export(['Plain']))).toEqual([]);
  });

  it("refuse a repo whose widget.json isn't valid, isn't its folder's type, or names a file it hasn't, writing nothing", async () => {
    const ws = setup();
    await ws.widgets.create(draft);
    const bytes = await ws.bundles.export();
    const manifest = JSON.parse(new TextDecoder().decode(unzip(bytes).get('widgets/Sales Bars/widget.json'))) as JsonObject;
    const withManifest = (changed: object) => edited(bytes, (files) => files.set('widgets/Sales Bars/widget.json', new TextEncoder().encode(JSON.stringify(changed))));
    const target = setup();
    for (const [repo, message] of [
      [withManifest({ ...manifest, license: '' }), /widgets\/Sales Bars\/widget.json isn't valid: \/license/],
      [withManifest({ ...manifest, widget: { ...(manifest.widget as JsonObject), subType: 'Other' } }), /is the widget "Other", whose folder is widgets\/Other\//],
      [edited(bytes, (files) => files.delete('widgets/Sales Bars/widget.css')), /names the stylesheet widget.css, which widgets\/Sales Bars\/ doesn't have/],
    ] as const) {
      expect(await rejection(target.bundles.import(repo, 'replace'))).toMatchObject({ code: Code.INVALID_ARGUMENT, message: expect.stringMatching(message) });
    }
    expect(await rejection(target.bundles.import(withManifest({ ...manifest, manifestVersion: 2 }), 'replace'))).toMatchObject({ code: Code.FAILED_PRECONDITION });
    expect(await target.widgets.list()).toEqual([]);
  });
});
