// The environment release of a workspace kept in a folder, or a repo, whose lock pins one: a new
// workspace's first sync takes that release, an earlier one than the app's too, and the lock it
// writes back keeps it; a workspace that pins a release already takes a newer one only, as an
// update another device took.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { SOURCES_ENVIRONMENT, type EnvironmentStatus } from '@microquant/contracts/sources';
import { STORAGE_SYNC, STORAGE_USE_FOLDER, STORAGE_USE_REPO } from '@microquant/contracts/storage';
import { describe, expect, it, vi } from 'vitest';
import { ENVIRONMENT, type EnvironmentReleases } from '../../src/environments/workspace.ts';
import { createRouter } from '../../src/router.ts';
import type { Repos } from '../../src/store/repo/index.ts';
import { Clock, Lock, ManualTimers, MemoryDeviceStore } from '../store/folder-fakes.ts';
import { MemoryFolder } from '../store/memory-folder.ts';
import { FakeGitHub } from '../store/repo-fakes.ts';

const CONTEXT = { metadata: {}, signal: new AbortController().signal };
const DAGBOARDS = { org: '_root', name: '_private', objectType: 'mq.dagboard.Dagboard' };
const DAGBOARD = { '@type': 'mq.dagboard.Dagboard', tabs: [{ name: 'Main' }] };
// Each release's assets, where the app keeps them
const ASSETS: Record<string, string> = {
  'py-2026.09': 'https://app.test/pyodide/9999/', 'py-2026.10': 'https://app.test/pyodide/aaaa/', 'py-2026.11': 'https://app.test/pyodide/bbbb/',
};
const LOCK = '.dagboard/lock.json';

type Call = (method: string, body?: unknown) => Promise<unknown>;

// A place a workspace is kept in, which each browser chooses in Storage
interface Place {
  repos?: () => Repos;
  choose(call: Call): Promise<unknown>;
  // The release the place's lock pins
  release(): string | undefined;
}

const inFolder = (folder = new MemoryFolder()): Place => ({
  choose: (call) => call(STORAGE_USE_FOLDER, { folder }),
  release: () => (folder.json(LOCK) as { environment?: string } | undefined)?.environment,
});

const inRepo = (): Place => {
  const host = new FakeGitHub();
  const repo = host.repo('ada/dagboards');
  return {
    repos: () => host.repos(),
    choose: (call) => call(STORAGE_USE_REPO, repo),
    release: () => {
      const text = host.text(repo, LOCK);
      return text === undefined ? undefined : (JSON.parse(text) as { environment?: string }).environment;
    },
  };
};

// A browser of its own, whose app's release is `current`
function browser(place: Place, current: string) {
  const releases = {
    current: vi.fn(async () => current),
    assets: vi.fn(async (release: string) => ASSETS[release]),
    use: vi.fn<(assets: string) => void>(),
    hosts: () => ({ hosts: new Map(), sandboxHosts: () => ({ hosts: new Map(), close: () => {} }), close: () => {} }),
  } satisfies EnvironmentReleases;
  const router = createRouter({
    environments: releases,
    folder: {
      indexedDB: new IDBFactory(), device: new MemoryDeviceStore(), exclusive: new Lock().run, timers: new ManualTimers(), observe: null,
      onError: () => {}, ...(place.repos !== undefined && { repos: place.repos() }),
    },
  });
  const call: Call = (method, body = {}) => router.unary(method, body, CONTEXT);
  return {
    call, releases,
    // Keeps the workspace in the place, as the user does: the first sync's review, where there's one, is continued
    keep: async () => {
      const status = await place.choose(call) as { review?: { first?: unknown } };
      return status.review?.first === undefined ? status : call(STORAGE_SYNC, { confirm: true });
    },
    sync: () => call(STORAGE_SYNC),
    save: (objectId: string) => call('mq.object_store.SimpleObjectStore/PutObject', { bucket: DAGBOARDS, objectId, object: DAGBOARD }),
    status: () => call(SOURCES_ENVIRONMENT) as Promise<EnvironmentStatus>,
    pinned: async () => {
      const got = await call('mq.object_store.SimpleObjectStore/GetObject', {
        objectRef: { bucket: { ...DAGBOARDS, objectType: ENVIRONMENT.type }, ref: { objectId: ENVIRONMENT.id } },
      }).catch(() => undefined) as { object?: { release?: string } } | undefined;
      return got?.object?.release;
    },
  };
}

describe.each([['a folder', () => inFolder()], ['a GitHub repo', inRepo]] as const)('a new workspace kept in %s whose lock pins a release', (_name, make) => {
  it("takes it on its first sync, an earlier one than the app's too, and the lock it writes keeps it", async () => {
    const place = make();
    // Another browser, whose app is on py-2026.10, keeps its workspace there
    const earlier = browser(place, 'py-2026.10');
    await earlier.save('Prices');
    await earlier.keep();
    expect(place.release()).toBe('py-2026.10');

    // A new browser, whose app is on py-2026.11, keeps its workspace there too, and syncs again
    const fresh = browser(place, 'py-2026.11');
    await fresh.keep();
    expect(place.release()).toBe('py-2026.10');
    await fresh.sync();

    expect(await fresh.pinned()).toBe('py-2026.10');
    expect(await fresh.status()).toMatchObject({ pinned: 'py-2026.10', running: 'py-2026.10', current: 'py-2026.11', update: 'py-2026.11' });
    expect(fresh.releases.use).toHaveBeenLastCalledWith(ASSETS['py-2026.10']);
    expect(place.release()).toBe('py-2026.10');
    // A dagboard it saves leaves the pin
    await fresh.save('Rates');
    await fresh.sync();
    expect(await fresh.pinned()).toBe('py-2026.10');
    expect(place.release()).toBe('py-2026.10');
  });
});

describe('a workspace that pins a release, kept in a folder', () => {
  it("takes a newer release the folder's lock pins, and keeps its own over an earlier one", async () => {
    const clock = new Clock();
    const folder = new MemoryFolder({ clock: clock.ms });
    const place = inFolder(folder);
    const pinned = browser(place, 'py-2026.10');
    await pinned.save('Prices');
    await vi.waitFor(async () => expect(await pinned.pinned()).toBe('py-2026.10'));
    await pinned.keep();
    expect(place.release()).toBe('py-2026.10');

    // Another device took the update
    clock.tick();
    folder.edit(LOCK, (lock) => {
      lock.environment = 'py-2026.11';
    });
    await pinned.sync();
    await vi.waitFor(async () => expect(await pinned.pinned()).toBe('py-2026.11'));
    expect(place.release()).toBe('py-2026.11');

    // An earlier release leaves the pin, and the lock goes back to it
    clock.tick();
    folder.edit(LOCK, (lock) => {
      lock.environment = 'py-2026.09';
    });
    await pinned.sync();
    expect(await pinned.pinned()).toBe('py-2026.11');
    expect(place.release()).toBe('py-2026.11');
  });
});
