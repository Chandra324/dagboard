// Keep them, over each place the workspace can be kept: a repo on GitHub, on GitLab and on a git
// server (their fakes), and a folder in memory. A sync that stopped since the target lost the
// dagboards, a snapshot and the bricks the browser still has keeps the browser's versions once the
// user chooses to: it writes each back to the target, as a first sync would, deletes nothing in the
// browser, and the next sync has nothing to ask. One that would now delete more stops again, and a
// sync can't both confirm and keep. Keeping the browser's versions of files the target replaced
// copies the target's to conflicts/ first, and keeps a widget and a data file too. Storage's Sync
// with keep does it, and the window hears that the status changed.

import { Code } from '@microquant/contracts/rpc';
import { packageFileName, writePackageFile } from '@microquant/contracts/widget-packages';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { STORAGE_SYNC, SYNC_REPLACE_LIMIT, type StorageRepo, type StorageStatus } from '@microquant/contracts/storage';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StorageService, type SyncReport } from '../../src/store/index.ts';
import type { Repos } from '../../src/store/repo/index.ts';
import { InstalledWidgets } from '../../src/widgets/index.ts';
import { DAGBOARD, dagboardUsing, FUNCTION_INFO, saveBrick, searchMetadata, SNAPSHOT, snapshot, type Workspace } from '../bundles/fixtures.ts';
import { Clock } from './folder-fakes.ts';
import { device, tab, type Tab } from './folder-fixtures.ts';
import { FakeGitServer } from './git-server-fake.ts';
import { MemoryFolder } from './memory-folder.ts';
import { FakeGitHub, FakeGitLab } from './repo-fakes.ts';

let clock: Clock;
beforeEach(() => {
  clock = new Clock();
});

const save = (ws: Workspace, id: string, tabName: string) =>
  ws.store.save({ type: DAGBOARD, id, object: { ...dagboardUsing(), tabs: [{ name: tabName }] }, searchMetadata: searchMetadata(id) });

const tabsOf = async (ws: Workspace, id: string) =>
  ((await ws.store.get(DAGBOARD, id).catch(() => undefined))?.object as { tabs?: { name: string }[] } | undefined)?.tabs?.map(({ name }) => name);

const dagboards = async (ws: Workspace) => (await ws.store.list(DAGBOARD)).map(({ id }) => id);

// What the browser keeps: its dagboards, D1's tab, its snapshots, its bricks and its data files
const kept = async (ws: Workspace) => ({
  dagboards: await dagboards(ws), D1: await tabsOf(ws, 'D1'), snapshots: (await ws.store.list(SNAPSHOT)).map(({ id }) => id),
  bricks: (await ws.store.list(FUNCTION_INFO)).map(({ id }) => id), data: await ws.store.dataPaths(),
});

const SAMPLE = { dagboards: ['D1', 'D2'], D1: ['one'], snapshots: ['D1'], bricks: ['double'], data: ['prices.csv'] };

// Two dagboards, D1's snapshot, a brick and a data file
async function sample(t: Tab): Promise<void> {
  await save(t, 'D1', 'one');
  await save(t, 'D2', 'two');
  await t.store.save({ type: SNAPSHOT, id: 'D1', object: snapshot(1) });
  await saveBrick(t, '_private/double', 'def handle(x):\n    return 2 * x\n');
  await t.store.write({ data: [{ path: 'prices.csv', bytes: new TextEncoder().encode('close\n1\n') }] });
}

// The paths that hold the dagboards and the bricks, which a commit from elsewhere removes
const CONTENT = /^(dagboards|workspace|\.dagboard\/(bricks|snapshots))\//;

// What the review names, and the paths Keep them writes back, D1's snapshot too
const DELETED = [
  { kind: 'dagboard', name: 'D1', path: 'dagboards/D1.dgb' },
  { kind: 'dagboard', name: 'D2', path: 'dagboards/D2.dgb' },
  { kind: 'brick', name: 'double', path: 'workspace/double.py' },
];
const WRITTEN = ['dagboards/D1.dgb', 'dagboards/D2.dgb', 'workspace/double.py', '.dagboard/snapshots/D1.json'];

// A place the workspace can be kept, as the tests use it
interface Target {
  tab(): Tab;
  empty(name: string): StorageRepo | MemoryFolder;
  use(t: Tab, target: StorageRepo | MemoryFolder): Promise<SyncReport>;
  paths(target: StorageRepo | MemoryFolder): string[];
  text(target: StorageRepo | MemoryFolder, path: string): string | undefined;
  // Removes these paths, as a commit from elsewhere does
  remove(target: StorageRepo | MemoryFolder, paths: string[]): Promise<void>;
  close?(): void;
}

type Host = FakeGitHub | FakeGitServer;

function repoTarget(host: Host, path: (name: string) => string): Target {
  return {
    tab: () => tab(device(), clock, { repos: host.repos() as Repos }),
    empty: (name) => host.repo(path(name)),
    use: (t, repo) => t.useRepo(repo as StorageRepo),
    paths: (repo) => host.paths(repo as StorageRepo),
    text: (repo, p) => host.text(repo as StorageRepo, p),
    remove: async (repo, paths) => {
      await host.commit(repo as StorageRepo, 'Remove files elsewhere', Object.fromEntries(paths.map((p) => [p, null])));
    },
    ...(host instanceof FakeGitServer && { close: () => host.close() }),
  };
}

const TARGETS: [string, () => Target][] = [
  ['a GitHub repo', () => repoTarget(new FakeGitHub({ clock: clock.ms }), (name) => `ada/${name}`)],
  ['a GitLab project', () => repoTarget(new FakeGitLab({ clock: clock.ms }), (name) => `team/research/${name}`)],
  ['a repo on a git server', () => repoTarget(new FakeGitServer({ clock: clock.ms }), (name) => `ada/${name}.git`)],
  ['a folder', () => ({
    tab: () => tab(device(), clock),
    empty: () => new MemoryFolder({ clock: clock.ms }),
    use: (t, folder) => t.use(folder as MemoryFolder),
    paths: (folder) => (folder as MemoryFolder).paths(),
    text: (folder, p) => (folder as MemoryFolder).text(p),
    remove: async (folder, paths) => paths.forEach((p) => (folder as MemoryFolder).remove(p)),
  })],
];

describe.each(TARGETS)('Keep them with %s', (_name, make) => {
  let target: Target;
  beforeEach(() => {
    target = make();
  });
  afterEach(() => target.close?.());

  // A tab with the sample kept in a target, the target's text of each path it has then, and the
  // target after a commit elsewhere removed the dagboards, the snapshot and the bricks, which
  // stopped the sync
  async function paused(): Promise<{ a: Tab; there: StorageRepo | MemoryFolder; texts: Map<string, string | undefined> }> {
    const a = target.tab();
    await sample(a);
    const there = target.empty('dagboards');
    await target.use(a, there);
    clock.tick();
    const texts = new Map(WRITTEN.map((path) => [path, target.text(there, path)]));
    await target.remove(there, target.paths(there).filter((path) => CONTENT.test(path)));
    clock.tick();
    expect((await a.driver.sync())?.review).toEqual({ deleted: DELETED, replaced: [] });
    clock.tick();
    return { a, there, texts };
  }

  it("writes the browser's versions back to the target, deletes nothing, and the next sync asks nothing", async () => {
    const { a, there, texts } = await paused();

    const report = await a.driver.sync({ keep: true });

    expect(report).toMatchObject({ deleted: [], imported: [], conflicts: [] });
    expect(report?.review).toBeUndefined();
    expect(report?.written).toEqual(expect.arrayContaining(WRITTEN));
    expect(await kept(a)).toEqual(SAMPLE);
    WRITTEN.forEach((path) => expect(target.text(there, path), path).toBe(texts.get(path)));
    const status = await a.driver.status();
    expect(status).not.toHaveProperty('review');
    expect(status).not.toHaveProperty('undo');
    clock.tick();
    expect(await a.driver.sync()).toMatchObject({ written: [], removed: [], imported: [], deleted: [] });
    expect(await a.driver.status()).not.toHaveProperty('review');
  });

  it('stops again when, since the user saw it, the target lost more', async () => {
    const a = target.tab();
    await sample(a);
    const there = target.empty('dagboards');
    await target.use(a, there);
    clock.tick();
    await target.remove(there, ['dagboards/D1.dgb']);
    clock.tick();
    expect((await a.driver.sync())?.review?.deleted.map(({ name }) => name)).toEqual(['D1']);
    await target.remove(there, ['dagboards/D2.dgb']);
    clock.tick();

    const report = await a.driver.sync({ keep: true });

    expect(report?.review?.deleted.map(({ name }) => name)).toEqual(['D1', 'D2']);
    expect(target.paths(there)).not.toContain('dagboards/D1.dgb');
    expect(await dagboards(a)).toEqual(['D1', 'D2']);
  });

  it('refuses a sync that would both confirm and keep, and changes nothing', async () => {
    const { a, there } = await paused();
    const before = target.paths(there);

    await expect(a.driver.sync({ confirm: true, keep: true })).rejects.toMatchObject({ code: Code.INVALID_ARGUMENT });

    expect(await kept(a)).toEqual(SAMPLE);
    expect(target.paths(there)).toEqual(before);
    expect(await a.driver.status()).toMatchObject({ review: { deleted: DELETED } });
  });

  it('keeps the undo of an earlier sync the user confirmed, which still brings back what that one deleted', async () => {
    const { a, there } = await paused();
    await a.driver.sync({ confirm: true });
    clock.tick();
    await save(a, 'D3', 'three');
    await a.driver.sync();
    clock.tick();
    await target.remove(there, ['dagboards/D3.dgb']);
    clock.tick();
    expect((await a.driver.sync())?.review?.deleted.map(({ name }) => name)).toEqual(['D3']);

    await a.driver.sync({ keep: true });

    expect(target.paths(there)).toContain('dagboards/D3.dgb');
    expect(await a.driver.status()).toMatchObject({ undo: { deleted: DELETED } });
    clock.tick();
    await a.driver.sync({ undo: true });
    expect(await dagboards(a)).toEqual(['D1', 'D2', 'D3']);
  });
});

describe('Keep them where the folder replaced files', () => {
  it("writes the browser's versions over the folder's, after copying the folder's to conflicts/", async () => {
    const a = tab(device(), clock);
    for (let i = 0; i <= SYNC_REPLACE_LIMIT; i++) {
      await save(a, `D${i}`, 'here');
    }
    const folder = new MemoryFolder({ clock: clock.ms });
    await a.use(folder);
    clock.tick();
    for (let i = 0; i <= SYNC_REPLACE_LIMIT; i++) {
      folder.edit(`dagboards/D${i}.dgb`, (file) => {
        (file.dagboard as { tabs: { name: string }[] }).tabs = [{ name: 'elsewhere' }];
      });
    }
    clock.tick();
    expect((await a.driver.sync())?.review?.replaced).toHaveLength(SYNC_REPLACE_LIMIT + 1);
    const theirs = folder.text('dagboards/D0.dgb');
    const stamp = clock.now().toISOString().replace(/:/g, '-');

    const report = await a.driver.sync({ keep: true });

    expect(report).toMatchObject({ imported: [], deleted: [] });
    expect(report?.review).toBeUndefined();
    expect(report?.conflicts).toHaveLength(SYNC_REPLACE_LIMIT + 1);
    expect(await tabsOf(a, 'D0')).toEqual(['here']);
    expect(folder.text('dagboards/D0.dgb')).toContain('here');
    expect(folder.text(`conflicts/${stamp}/dagboards/D0.dgb`)).toBe(theirs);
    clock.tick();
    expect(await a.driver.sync()).toMatchObject({ written: [], imported: [], deleted: [] });
  });
});

describe('Keep them of a widget and a data file', () => {
  const CANDLESTICK: WidgetPackage = {
    manifest: {
      manifestVersion: 1, name: '@acme/candlestick', version: '1.2.0', license: 'MIT', repository: 'https://github.com/acme/candlestick', script: 'widget.js',
      widget: {
        kind: 'visualization', subType: 'Candlestick', icon: 'tabler:chart-candle', inputs: [{ name: '', type: 'float', container: 'series' }], outputs: [], settings: [],
        layout: { col: 0, row: 0, w: 6, h: 4 },
      },
    },
    script: "draw('1.2.0')",
  };

  it('writes back the widget the folder lost, and the data file it replaced', async () => {
    const a = tab(device(), clock);
    await sample(a);
    const widgets = new InstalledWidgets({ store: a.store, now: clock.now });
    await widgets.install(await writePackageFile(CANDLESTICK), packageFileName(CANDLESTICK.manifest));
    const folder = new MemoryFolder({ clock: clock.ms });
    await a.use(folder);
    clock.tick();
    folder.paths().filter((path) => path.startsWith('widgets/')).forEach((path) => folder.remove(path));
    folder.put('data/prices.csv', 'close\n2\n');
    clock.tick();
    expect((await a.driver.sync())?.review).toEqual({
      deleted: [{ kind: 'widget', name: 'Candlestick', path: 'widgets/Candlestick/' }],
      replaced: [{ kind: 'data', name: 'prices.csv', path: 'data/prices.csv' }],
    });
    const stamp = clock.now().toISOString().replace(/:/g, '-');

    await a.driver.sync({ keep: true });

    expect((await widgets.list()).map(({ record }) => [record.name, record.version])).toEqual([['@acme/candlestick', '1.2.0']]);
    expect(new TextDecoder().decode(await a.store.dataFile('prices.csv'))).toBe('close\n1\n');
    expect(folder.text('widgets/Candlestick/widget.js')).toBe("draw('1.2.0')");
    expect(folder.text('data/prices.csv')).toBe('close\n1\n');
    expect(folder.text(`conflicts/${stamp}/data/prices.csv`)).toBe('close\n2\n');
    clock.tick();
    expect((await a.driver.sync())?.review).toBeUndefined();
  });
});

describe("Storage's Sync with keep", () => {
  it("keeps the browser's versions, and tells the window the status changed", async () => {
    const a = tab(device(), clock);
    await sample(a);
    const folder = new MemoryFolder({ clock: clock.ms });
    await a.use(folder);
    clock.tick();
    folder.paths().filter((path) => CONTENT.test(path)).forEach((path) => folder.remove(path));
    clock.tick();
    const service = new StorageService(a.store, a.driver);
    const stopped = (await service.methods()[STORAGE_SYNC]({})) as StorageStatus;
    expect(stopped).toMatchObject({ review: { deleted: DELETED } });
    clock.tick();
    const listening = new AbortController();
    const changes = service.changes(listening.signal);
    expect((await changes.next()).value).toEqual({ bricks: [], dagboards: [], listening: true });
    const next = changes.next();

    const done = (await service.methods()[STORAGE_SYNC]({ keep: true })) as StorageStatus;

    expect(done).not.toHaveProperty('review');
    expect((await next).value).toEqual({ bricks: [], dagboards: [], status: true });
    expect(await kept(a)).toEqual(SAMPLE);
    expect(folder.paths()).toEqual(expect.arrayContaining(WRITTEN));
    listening.abort();
  });
});
