// Updating dagboards from a source the user added: an author's workspace shared as a repo,
// trusted in another, then changed and read again. The update takes the author's changes, file by
// file, as a diff since the commit the user trusted, keeps the user's own edits where both
// changed a file, and records the new commit, with the outside widget packages the source carries
// and their references at their own sources. Also listing the sources, and the
// methods' requests.

import { LIST_SOURCES, UPDATE_SOURCE, type BundleOrigin } from '@microquant/contracts/bundles';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { NPM_REGISTRY, packageFileName, writePackageFile } from '@microquant/contracts/widget-packages';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { describe, expect, it } from 'vitest';
import { BundleService } from '../../src/bundles/index.ts';
import { unzip, zip } from '../../src/bundles/files.ts';
import { fromTopFolder } from '../../src/bundles/repo.ts';
import { SOURCES } from '../../src/bundles/sources.ts';
import { InstalledWidgets } from '../../src/widgets/index.ts';
import { DAGBOARD, dagboardUsing, saveBrick, searchMetadata, snapshot, SNAPSHOT, workspace, type Workspace } from './fixtures.ts';

const encode = (value: string) => new TextEncoder().encode(value);
const REPO = { host: 'github.com', path: 'ada/dagboards' } as const;
const at = (commit: string): BundleOrigin => ({ kind: 'git', repo: REPO, ref: 'main', commit });
const FIRST = at('1'.repeat(40));
const SECOND = at('2'.repeat(40));
const THIRD = at('3'.repeat(40));
const DOUBLE = 'def handle(x):\n    return 2 * x\n';
const TRIPLE = 'def handle(x):\n    return 3 * x\n';
const UPPER = 'def handle(s):\n    return s.upper()\n';

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

// Ada's workspace: Doubling, which uses double and has results, and Shouting, which uses upper, with a data file
async function ada(): Promise<Workspace> {
  const author = workspace();
  await saveBrick(author, '_private/double', DOUBLE);
  await saveBrick(author, '_private/upper', UPPER);
  await author.store.save({ type: DAGBOARD, id: 'Doubling', object: dagboardUsing('_private/double'), searchMetadata: searchMetadata('Doubles') });
  await author.store.save({ type: SNAPSHOT, id: 'Doubling', object: snapshot(2) });
  await author.store.save({ type: DAGBOARD, id: 'Shouting', object: dagboardUsing('_private/upper') });
  await author.store.write({ data: [{ path: 'prices.csv', bytes: encode('close\n1\n') }] });
  return author;
}

// The author's workspace as its repo has it, as ReadSource reads it
const shared = async (author: Workspace): Promise<Uint8Array> => zip(fromTopFolder(unzip(await author.bundles.exportRepo())));

// Ada's repo trusted in a new workspace, at FIRST
async function trusted(author: Workspace): Promise<Workspace> {
  const user = workspace({ now: () => new Date('2026-10-20T08:00:00.000Z') });
  await user.bundles.import(await shared(author), 'replace', { source: FIRST });
  return user;
}

const code = async (ws: Workspace, id: string) => (await ws.registry.temporaryBricks()).find(({ functionId }) => functionId === id)?.info.code;
const dataText = async (ws: Workspace, path: string) => {
  const file = (await ws.store.dataFiles()).find((it) => it.path === path);
  return file && new TextDecoder().decode(file.bytes);
};

describe('an update from a source', () => {
  it('shows a changed brick as its diff since the trusted commit, writing nothing, and once trusted takes it and records the new commit', async () => {
    const author = await ada();
    const user = await trusted(author);
    await saveBrick(author, '_private/double', TRIPLE);
    const bundle = await shared(author);

    const review = await user.bundles.update(['Doubling', 'Shouting'], bundle, SECOND, { untrusted: true });
    expect(review).toEqual({
      origin: SECOND,
      files: [{
        path: 'workspace/double.py', kind: 'brick', id: '_private/double', change: 'changed', kept: false, text: TRIPLE,
        diff: '--- a/workspace/double.py\n+++ b/workspace/double.py\n@@ -1,2 +1,2 @@\n def handle(x):\n-    return 2 * x\n+    return 3 * x\n',
      }],
      modules: ['workspace'],
    });
    expect(await code(user, '_private/double')).toBe(DOUBLE);
    expect(await user.bundles.source('Doubling')).toMatchObject({ origin: FIRST });

    expect(await user.bundles.update(['Doubling', 'Shouting'], bundle, SECOND)).toEqual(review);
    expect(await code(user, '_private/double')).toBe(TRIPLE);
    for (const id of ['Doubling', 'Shouting']) {
      expect(await user.bundles.source(id)).toMatchObject({ file: 'github.com/ada/dagboards', origin: SECOND, changed: [] });
    }
    // Read again at the same commit, there's nothing to take
    expect((await user.bundles.update(['Doubling', 'Shouting'], bundle, SECOND, { untrusted: true })).files).toEqual([]);
  });

  it("keeps a brick the user changed too, and lists it, and takes the author's change where the user didn't", async () => {
    const author = await ada();
    const user = await trusted(author);
    const mine = 'def handle(x):\n    return 4 * x\n';
    await saveBrick(user, '_private/double', mine);
    // Only the user changed double: there's nothing to update
    expect((await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND, { untrusted: true })).files).toEqual([]);

    await saveBrick(author, '_private/double', TRIPLE);
    await saveBrick(author, '_private/upper', 'def handle(s):\n    return s.upper() + "!"\n');
    const { files } = await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND);
    expect(files.map(({ id, change, kept }) => ({ id, change, kept }))).toEqual([
      { id: '_private/double', change: 'changed', kept: true },
      { id: '_private/upper', change: 'changed', kept: false },
    ]);
    // Its diff is from the user's version, which the user keeps
    expect(files[0]!.diff).toContain('-    return 4 * x\n+    return 3 * x\n');
    expect(await code(user, '_private/double')).toBe(mine);
    expect(await code(user, '_private/upper')).toBe('def handle(s):\n    return s.upper() + "!"\n');
    // The user's edit doesn't lock the dagboard, and isn't a change the next read of the same commit takes
    expect(await user.bundles.source('Doubling')).toMatchObject({ origin: SECOND, changed: [] });
    expect((await user.bundles.update(['Doubling', 'Shouting'], await shared(author), THIRD, { untrusted: true })).files).toEqual([]);
  });

  it('takes a dagboard the author changed, with the results the source keeps, keeps one the user changed too, and one the author removed', async () => {
    const author = await ada();
    const user = await trusted(author);
    await user.store.save({ type: DAGBOARD, id: 'Shouting', object: dagboardUsing('_private/upper', '_private/upper') });
    await author.store.save({ type: DAGBOARD, id: 'Doubling', object: dagboardUsing('_private/double'), searchMetadata: searchMetadata('Doubles, now with tags', 'math') });
    await author.store.save({ type: DAGBOARD, id: 'Shouting', object: dagboardUsing('_private/upper', '_private/double') });
    await user.store.save({ type: SNAPSHOT, id: 'Doubling', object: snapshot(4) });

    const { files } = await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND);
    expect(files.map(({ path, change, kept }) => ({ path, change, kept }))).toEqual([
      { path: 'dagboards/Doubling.dgb', change: 'changed', kept: false },
      { path: 'dagboards/Shouting.dgb', change: 'changed', kept: true },
    ]);
    expect(files[0]!.diff).toMatch(/^--- a\/dagboards\/Doubling\.dgb\n\+\+\+ b\/dagboards\/Doubling\.dgb\n@@ /);
    expect(files[0]!.diff).toContain('-  "description": "Doubles",\n+  "description": "Doubles, now with tags",\n');
    // The user's Shouting runs upper twice, and the author's double too
    expect(files[1]!.diff).toContain('-            "functionId": "upper",\n+            "functionId": "double",\n');
    expect((await user.store.get(DAGBOARD, 'Doubling')).metadata.searchMetadata).toMatchObject({ singleValue: { description: 'Doubles, now with tags' } });
    // The repo keeps no results for it, so the old ones go
    expect(await rejection(user.store.get(SNAPSHOT, 'Doubling'))).toMatchObject({ code: Code.NOT_FOUND });
    expect((await user.store.get(DAGBOARD, 'Shouting')).object).toMatchObject(dagboardUsing('_private/upper', '_private/upper'));

    await author.store.delete(DAGBOARD, 'Shouting');
    const removed = await user.bundles.update(['Doubling', 'Shouting'], await shared(author), THIRD);
    expect(removed.files).toEqual([{ path: 'dagboards/Shouting.dgb', kind: 'dagboard', id: 'Shouting', change: 'removed', kept: true }]);
    expect(await user.bundles.source('Shouting')).toMatchObject({ origin: SECOND, changed: [] });
    expect(await user.bundles.source('Doubling')).toMatchObject({ origin: THIRD, changed: [] });
  });

  it("takes the author's data files and new bricks, and keeps a data file the user changed too", async () => {
    const author = await ada();
    const user = await trusted(author);
    await author.store.write({ data: [{ path: 'prices.csv', bytes: encode('close\n1\n2\n') }, { path: 'rates.csv', bytes: encode('rate\n5\n') }] });
    await saveBrick(author, '_private/halve', 'def handle(x):\n    return x / 2\n');
    await author.store.save({ type: DAGBOARD, id: 'Doubling', object: dagboardUsing('_private/double', '_private/halve'), searchMetadata: searchMetadata('Doubles') });

    const { files } = await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND);
    expect(files.map(({ path, change, kept }) => ({ path, change, kept }))).toEqual([
      { path: 'workspace/halve.py', change: 'added', kept: false },
      { path: 'dagboards/Doubling.dgb', change: 'changed', kept: false },
      { path: 'data/prices.csv', change: 'changed', kept: false },
      { path: 'data/rates.csv', change: 'added', kept: false },
    ]);
    expect(files[0]!.diff).toBe('--- /dev/null\n+++ b/workspace/halve.py\n@@ -0,0 +1,2 @@\n+def handle(x):\n+    return x / 2\n');
    expect(await code(user, '_private/halve')).toBe('def handle(x):\n    return x / 2\n');
    expect(await dataText(user, 'rates.csv')).toBe('rate\n5\n');

    await user.store.write({ data: [{ path: 'prices.csv', bytes: encode('mine\n') }] });
    await author.store.write({ data: [{ path: 'prices.csv', bytes: encode('close\n3\n') }] });
    const kept = await user.bundles.update(['Doubling', 'Shouting'], await shared(author), THIRD);
    expect(kept.files).toEqual([{ path: 'data/prices.csv', kind: 'data', id: 'prices.csv', change: 'changed', kept: true }]);
    expect(await dataText(user, 'prices.csv')).toBe('mine\n');
  });

  it('of a dagboard trusted from a file, before sources had pins, takes the bricks as they were trusted and keeps its dagboard', async () => {
    const author = await ada();
    const user = workspace();
    await user.bundles.import(await shared(author), 'replace', { source: 'dagboards.zip' });
    await saveBrick(author, '_private/double', TRIPLE);
    await author.store.save({ type: DAGBOARD, id: 'Doubling', object: dagboardUsing('_private/double'), searchMetadata: searchMetadata('Changed') });
    const { files } = await user.bundles.update(['Doubling'], await shared(author), { kind: 'file', name: 'dagboards-2.zip' });
    expect(files.map(({ id, kept }) => ({ id, kept }))).toEqual([{ id: '_private/double', kept: false }, { id: 'Doubling', kept: true }]);
    expect(await user.bundles.source('Doubling')).toMatchObject({ file: 'dagboards-2.zip', origin: { kind: 'file', name: 'dagboards-2.zip' } });
    // Its pin now says what the source had
    const pin = ((await user.store.get(SOURCES.type, SOURCES.id)).object as { dagboards: Record<string, { pin?: unknown }> }).dagboards.Doubling!.pin;
    expect(pin).toEqual({ bricks: { double: expect.any(String) }, dagboard: expect.any(String), data: { 'prices.csv': expect.any(String) } });
  });

  it("is refused for a dagboard that didn't come from outside, and for a request that names no dagboards or origin", async () => {
    const author = await ada();
    const user = await trusted(author);
    await user.store.save({ type: DAGBOARD, id: 'Mine', object: dagboardUsing() });
    const bundle = await shared(author);
    expect(await rejection(user.bundles.update(['Mine'], bundle, SECOND))).toMatchObject({ code: Code.NOT_FOUND });
    expect(await rejection(user.bundles.update(['Gone'], bundle, SECOND))).toMatchObject({ code: Code.NOT_FOUND });
    expect(await rejection(user.bundles.update([], bundle, SECOND))).toMatchObject({ code: Code.INVALID_ARGUMENT });
    expect(await rejection(user.bundles.update(['Doubling'], bundle, { kind: 'git', repo: REPO, ref: 'main', commit: 'abc' }))).toMatchObject({ code: Code.INVALID_ARGUMENT });

    const methods = new BundleService(user.bundles).methods();
    const context = { metadata: {}, signal: new AbortController().signal };
    const call = async (body: unknown) => methods[UPDATE_SOURCE]!(body, context);
    for (const body of [{}, { dagboards: ['Doubling'], bundle }, { dagboards: 'Doubling', origin: SECOND, bundle }, { dagboards: ['Doubling'], origin: SECOND, bundle: 'x' }]) {
      expect((await rejection(call(body))).code, JSON.stringify(Object.keys(body))).toBe(Code.INVALID_ARGUMENT);
    }
    await expect(call({ dagboards: ['Doubling'], origin: SECOND, bundle, untrusted: true })).resolves.toMatchObject({ files: [] });
  });
});

describe("an update's outside widget packages, each file by file", () => {
  // A package of an outside widget, at a version, whose widget has the type `subType`
  const widget = (name: string, version: string, subType: string): WidgetPackage => ({
    manifest: {
      manifestVersion: 1, name, version, license: 'MIT', repository: `https://github.com/${name.slice(1)}`, script: 'widget.js',
      widget: {
        kind: 'visualization', subType, icon: 'tabler:chart-line', inputs: [{ name: '', type: 'float', container: 'series' }], outputs: [], settings: [],
        layout: { col: 0, row: 0, w: 6, h: 4 },
      },
    },
    script: `draw('${version}')`,
  });
  const widgetsOf = (ws: Workspace) => new InstalledWidgets({ store: ws.store });
  const install = async (ws: Workspace, pkg: WidgetPackage) => widgetsOf(ws).install(await writePackageFile(pkg), packageFileName(pkg.manifest));
  const installed = async (ws: Workspace) => (await widgetsOf(ws).list()).map(({ record }) => [record.name, record.version, record.source]);

  it("installs those the author added or changed, keeps one the user changed too, and says why one whose widget's type is taken isn't", async () => {
    const author = await ada();
    await install(author, widget('@acme/candlestick', '1.0.0', 'Candlestick'));
    await install(author, widget('@acme/symbol', '1.0.0', 'Symbol'));
    const user = await trusted(author);
    expect(await installed(user)).toEqual([
      ['@acme/candlestick', '1.0.0', 'github.com/ada/dagboards'], ['@acme/symbol', '1.0.0', 'github.com/ada/dagboards'],
    ]);
    // The user installs another version of symbol, and a package of their own
    await install(user, widget('@acme/symbol', '1.1.0', 'Symbol'));
    await install(user, widget('@mine/heatmap', '1.0.0', 'Heat Grid'));
    // The author releases candlestick and symbol again, and adds a gauge, and a package whose widget's type is the user's heatmap's
    await install(author, widget('@acme/candlestick', '1.1.0', 'Candlestick'));
    await install(author, widget('@acme/symbol', '1.2.0', 'Symbol'));
    await install(author, widget('@acme/gauge', '1.0.0', 'Dial Gauge'));
    await install(author, widget('@acme/heat', '1.0.0', 'Heat Grid'));
    const bundle = await shared(author);

    const review = await user.bundles.update(['Doubling', 'Shouting'], bundle, SECOND, { untrusted: true });
    const refused = "its widget's type, Heat Grid, is @mine/heatmap's, which is installed";
    // Each package's files, in its type's folder, as the repo layout keeps a widget's
    expect(review.files.map(({ path, kind, id, change, kept, refused }) => ({ path, kind, id, change, kept, refused }))).toEqual([
      { path: 'widgets/Candlestick/widget.js', kind: 'widget', id: '@acme/candlestick', change: 'changed', kept: false },
      { path: 'widgets/Candlestick/widget.json', kind: 'widget', id: '@acme/candlestick', change: 'changed', kept: false },
      { path: 'widgets/Dial Gauge/widget.js', kind: 'widget', id: '@acme/gauge', change: 'added', kept: false },
      { path: 'widgets/Dial Gauge/widget.json', kind: 'widget', id: '@acme/gauge', change: 'added', kept: false },
      { path: 'widgets/Heat Grid/widget.js', kind: 'widget', id: '@acme/heat', change: 'added', kept: false, refused },
      { path: 'widgets/Heat Grid/widget.json', kind: 'widget', id: '@acme/heat', change: 'added', kept: false, refused },
      { path: 'widgets/Symbol/widget.js', kind: 'widget', id: '@acme/symbol', change: 'changed', kept: true },
      { path: 'widgets/Symbol/widget.json', kind: 'widget', id: '@acme/symbol', change: 'changed', kept: true },
    ]);
    // With the source's text, and its diff from the workspace's, the user's own for a package kept
    const [script, manifest, added] = review.files;
    expect(script).toMatchObject({ text: "draw('1.1.0')", diff: expect.stringMatching(/^-draw\('1\.0\.0'\)\n\+draw\('1\.1\.0'\)$/m) });
    expect(manifest!.diff).toMatch(/^- {2}"version": "1\.0\.0",\n\+ {2}"version": "1\.1\.0",$/m);
    expect(added!.diff).toMatch(/^\+draw\('1\.0\.0'\)$/m);
    expect(review.files[6]!.diff).toMatch(/^-draw\('1\.1\.0'\)\n\+draw\('1\.2\.0'\)$/m);
    expect(await installed(user)).toEqual([
      ['@acme/candlestick', '1.0.0', 'github.com/ada/dagboards'], ['@acme/symbol', '1.1.0', 'acme-symbol-1.1.0.tgz'], ['@mine/heatmap', '1.0.0', 'mine-heatmap-1.0.0.tgz'],
    ]);

    expect(await user.bundles.update(['Doubling', 'Shouting'], bundle, SECOND)).toEqual(review);
    expect(await installed(user)).toEqual([
      ['@acme/candlestick', '1.1.0', 'github.com/ada/dagboards'], ['@acme/gauge', '1.0.0', 'github.com/ada/dagboards'],
      ['@acme/symbol', '1.1.0', 'acme-symbol-1.1.0.tgz'], ['@mine/heatmap', '1.0.0', 'mine-heatmap-1.0.0.tgz'],
    ]);
    // Read again, the source has nothing new: the package it couldn't install isn't offered again until it changes
    expect((await user.bundles.update(['Doubling', 'Shouting'], bundle, THIRD, { untrusted: true })).files).toEqual([]);
  });

  it('pins them in the sources once trusted, and leaves alone one the user removed until the author changes it', async () => {
    const author = await ada();
    await install(author, widget('@acme/candlestick', '1.0.0', 'Candlestick'));
    const user = await trusted(author);
    const pin = ((await user.store.get(SOURCES.type, SOURCES.id)).object as { dagboards: Record<string, { pin?: { widgets?: unknown } }> }).dagboards.Doubling!.pin;
    expect(pin?.widgets).toEqual({ '@acme/candlestick': expect.stringMatching(/^[0-9a-f]{64}$/) });

    await widgetsOf(user).remove('@acme/candlestick');
    expect((await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND, { untrusted: true })).files).toEqual([]);

    await install(author, widget('@acme/candlestick', '2.0.0', 'Candlestick'));
    expect((await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND)).files).toMatchObject([
      { path: 'widgets/Candlestick/widget.js', id: '@acme/candlestick', change: 'added', kept: false },
      { path: 'widgets/Candlestick/widget.json', id: '@acme/candlestick', change: 'added', kept: false },
    ]);
    expect(await installed(user)).toEqual([['@acme/candlestick', '2.0.0', 'github.com/ada/dagboards']]);
  });

  it('offers every package the source carries for a dagboard trusted before its pin had packages', async () => {
    const author = await ada();
    const user = await trusted(author);
    await install(author, widget('@acme/candlestick', '1.0.0', 'Candlestick'));
    expect((await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND)).files).toMatchObject([
      { id: '@acme/candlestick', change: 'added', kept: false }, { id: '@acme/candlestick', change: 'added', kept: false },
    ]);
    expect(await installed(user)).toEqual([['@acme/candlestick', '1.0.0', 'github.com/ada/dagboards']]);
  });

  it("installs one with its reference at the source it came from, as the source's lock gives it", async () => {
    const author = await ada();
    const user = await trusted(author);
    const from = { name: '@acme/candlestick', version: '1.0.0', ref: 'npm:@acme/candlestick@1.0.0', registry: NPM_REGISTRY };
    await widgetsOf(author).install(await writePackageFile(widget(from.name, from.version, 'Candlestick')), 'registry.npmjs.org/@acme/candlestick', from);
    await user.bundles.update(['Doubling', 'Shouting'], await shared(author), SECOND);
    expect((await widgetsOf(user).list()).map(({ record }) => record)).toEqual([
      expect.objectContaining({ name: '@acme/candlestick', source: 'github.com/ada/dagboards', ref: 'npm:@acme/candlestick@1.0.0' }),
    ]);
    expect((await widgetsOf(user).list())[0]!.record).not.toHaveProperty('registry');
  });
});

describe('the sources', () => {
  it('list every dagboard that came from outside, with where it came from, in id order', async () => {
    const author = await ada();
    const user = await trusted(author);
    await user.store.save({ type: DAGBOARD, id: 'Mine', object: dagboardUsing() });
    const listed = await new BundleService(user.bundles).methods()[LIST_SOURCES]!(undefined, { metadata: {}, signal: new AbortController().signal });
    expect(listed).toEqual([
      expect.objectContaining({ dagboard: 'Doubling', origin: FIRST, bricks: { '_private/double': expect.any(String) }, changed: [] }),
      expect.objectContaining({ dagboard: 'Shouting', origin: FIRST, bricks: { '_private/upper': expect.any(String) }, changed: [] }),
    ]);
    expect(await workspace().bundles.listSources()).toEqual([]);
  });
});
