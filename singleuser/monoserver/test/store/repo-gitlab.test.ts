// The workspace kept in a project on GitLab, over its fake (repo-fakes.ts), as
// repo.test.ts keeps it on GitHub: an empty project in a group of groups gets the workspace as its
// first commit, which another browser opens; each sync is one commit, and one that finds nothing
// new reads the branch alone; another device's commit comes in, with a conflict copy for a file
// changed on both sides; a file another device changes while the sync commits stops the commit, and
// one of another file stays under it, which the next sync reads; a tree of more than a page, and a
// file's metadata, where the browser hides GitLab's headers too; a token GitLab refuses, and one
// that can't push, to the project or to a protected branch; and Storage's UseRepo for a project.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { STORAGE_REPO_TOKEN, STORAGE_USE_REPO, type StorageRepo } from '@microquant/contracts/storage';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Repos } from '../../src/store/repo/index.ts';
import { StorageService } from '../../src/store/index.ts';
import { DAGBOARD, dagboardUsing, searchMetadata, type Workspace } from '../bundles/fixtures.ts';
import { Clock } from './folder-fakes.ts';
import { device, tab, type Tab } from './folder-fixtures.ts';
import { FakeGitLab } from './repo-fakes.ts';

let clock: Clock;
let gitlab: FakeGitLab;
beforeEach(() => {
  clock = new Clock();
  gitlab = new FakeGitLab({ clock: clock.ms });
});

const PROJECT = 'team/research/dagboards';
const ENCODED = encodeURIComponent(PROJECT);

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

const save = (ws: Workspace, id: string, tabName: string) =>
  ws.store.save({ type: DAGBOARD, id, object: { ...dagboardUsing(), tabs: [{ name: tabName }] }, searchMetadata: searchMetadata(id) });

const tabsOf = async (ws: Workspace, id: string) =>
  ((await ws.store.get(DAGBOARD, id))?.object as { tabs?: { name: string }[] } | undefined)?.tabs?.map(({ name }) => name);

const tabsIn = (repo: StorageRepo, id: string) =>
  (JSON.parse(gitlab.text(repo, `dagboards/${id}.dgb`) ?? '{}') as { dagboard?: { tabs?: { name: string }[] } }).dagboard?.tabs?.map(({ name }) => name);

// A dagboard's .dgb, edited on another device and committed to the branch
async function editInRepo(repo: StorageRepo, id: string, tabName: string): Promise<void> {
  const dgb = JSON.parse(gitlab.text(repo, `dagboards/${id}.dgb`)!) as { dagboard: { tabs: { name: string }[] } };
  dgb.dagboard.tabs = [{ name: tabName }];
  await gitlab.commit(repo, `Edit ${id} elsewhere`, { [`dagboards/${id}.dgb`]: `${JSON.stringify(dgb, null, 2)}\n` });
}

const stamp = () => clock.now().toISOString().replace(/:/g, '-');

const tabOver = (repos = gitlab.repos()): Tab => tab(device(), clock, { repos });

// A tab whose workspace is kept in a new, empty project, with two dagboards
async function synced(): Promise<{ a: Tab; repo: StorageRepo }> {
  const a = tabOver();
  await save(a, 'D1', 'one');
  await save(a, 'D2', 'two');
  const repo = gitlab.repo(PROJECT);
  await a.useRepo(repo);
  clock.tick();
  return { a, repo };
}

describe('a workspace kept in a GitLab project', () => {
  it('fills an empty project with the workspace as its first commit, which another browser opens as it is', async () => {
    const { a, repo } = await synced();

    expect(gitlab.paths(repo)).toEqual(expect.arrayContaining(['.dagboard/lock.json', 'README.md', 'dagboards/D1.dgb', 'dagboards/D2.dgb', 'pyproject.toml']));
    expect(gitlab.log(repo)).toEqual(['Save dagboards "D1" and "D2"']);
    expect(await a.driver.status()).toMatchObject({
      location: 'folder', folder: `gitlab.com/${PROJECT}`, repo: { host: 'gitlab.com', path: PROJECT, branch: 'main' }, access: 'granted',
    });

    const b = tabOver();
    gitlab.requests.length = 0;
    await b.useRepo(repo);
    expect(await tabsOf(b, 'D2')).toEqual(['two']);
    expect(gitlab.log(repo)).toHaveLength(1);
  });

  it('commits each save as one commit, with each file checked first, and reads the branch alone when nothing changed', async () => {
    const { a, repo } = await synced();
    await save(a, 'D1', 'uno');
    gitlab.requests.length = 0;

    expect(await a.driver.sync()).toMatchObject({ written: ['dagboards/D1.dgb'] });
    expect(gitlab.log(repo)[0]).toBe('Save dagboard "D1"');
    expect(tabsIn(repo, 'D1')).toEqual(['uno']);
    expect(gitlab.requests).toEqual([
      `GET /projects/${PROJECT}/repository/branches/main`,
      `HEAD /projects/${PROJECT}/repository/files/dagboards/D1.dgb?ref=main`,
      `POST /projects/${PROJECT}/repository/commits`,
    ]);

    gitlab.requests.length = 0;
    clock.tick();
    expect(await a.driver.sync()).toMatchObject({ written: [], imported: [] });
    expect(gitlab.requests).toEqual([`GET /projects/${PROJECT}/repository/branches/main`]);
    expect(gitlab.requests[0]).not.toContain(ENCODED);
  });

  it("brings another device's commit in, and keeps both sides of a file changed on both, the older as a conflict copy", async () => {
    const { a, repo } = await synced();
    await editInRepo(repo, 'D2', 'Elsewhere');
    clock.tick();
    await editInRepo(repo, 'D1', 'Elsewhere');
    const elsewhere = gitlab.text(repo, 'dagboards/D1.dgb');
    clock.tick();
    await save(a, 'D1', 'Here');
    clock.tick();

    const report = await a.driver.sync();

    expect(report).toMatchObject({ imported: ['dagboards/D2.dgb'], conflicts: [`conflicts/${stamp()}/dagboards/D1.dgb`] });
    expect(await tabsOf(a, 'D2')).toEqual(['Elsewhere']);
    expect(tabsIn(repo, 'D1')).toEqual(['Here']);
    expect(gitlab.text(repo, `conflicts/${stamp()}/dagboards/D1.dgb`)).toBe(elsewhere);
  });

  it('commits nothing when another device changes a file of the commit meanwhile, and the next sync keeps the newer, with a conflict copy', async () => {
    const { a, repo } = await synced();
    await save(a, 'D1', 'Here');
    // Another device commits D1 between the sync's read of the branch and its commit
    gitlab.fail = (request) => {
      if (request.method === 'HEAD') {
        gitlab.fail = undefined;
        void editInRepo(repo, 'D1', 'Elsewhere');
      }
      return undefined;
    };
    clock.tick();

    expect((await rejection(a.driver.sync())).code).toBe(Code.ABORTED);
    expect(tabsIn(repo, 'D1')).toEqual(['Elsewhere']);
    expect(gitlab.log(repo)[0]).toBe('Edit D1 elsewhere');

    clock.tick();
    // The other device's change is the newer
    const report = await a.driver.sync();
    expect(report?.conflicts).toEqual([`conflicts/${stamp()}/dagboards/D1.dgb`]);
    expect(await tabsOf(a, 'D1')).toEqual(['Elsewhere']);
    expect(gitlab.text(repo, `conflicts/${stamp()}/dagboards/D1.dgb`)).toContain('"Here"');
  });

  it("puts the commit on another device's commit of other files, and the next sync reads the branch and brings them in", async () => {
    const { a, repo } = await synced();
    await save(a, 'D1', 'Here');
    gitlab.fail = (request) => {
      if (request.method === 'POST') {
        gitlab.fail = undefined;
        void gitlab.commit(repo, 'Add notes elsewhere', { 'data/notes.csv': 'a\n' });
      }
      return undefined;
    };
    clock.tick();

    expect(await a.driver.sync()).toMatchObject({ written: ['dagboards/D1.dgb'] });
    expect(gitlab.log(repo).slice(0, 2)).toEqual(['Save dagboard "D1"', 'Add notes elsewhere']);

    gitlab.requests.length = 0;
    clock.tick();
    expect(await a.driver.sync()).toMatchObject({ imported: ['data/notes.csv'], written: [], conflicts: [] });
    expect(gitlab.requests).toContain(`GET /projects/${PROJECT}/repository/tree?ref=${gitlab.head(repo)}&recursive=true&per_page=100&page=1`);
    expect(gitlab.log(repo)).toHaveLength(3);
  });

  it('reads a tree of more than a page, each page naming the next or, with the headers hidden, while the page is full', async () => {
    const { repo } = await synced();
    const many = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`data/f${i}.csv`, `${i}\n`]));
    await gitlab.commit(repo, 'Add files elsewhere', many);
    const tree = (page: number) => `GET /projects/${PROJECT}/repository/tree?ref=${gitlab.head(repo)}&recursive=true&per_page=100&page=${page}`;

    for (const hidden of [false, true]) {
      gitlab.hideHeaders = hidden;
      const b = tabOver();
      gitlab.requests.length = 0;
      await b.useRepo(repo);
      expect((await b.store.dataPaths()).length, `headers hidden: ${hidden}`).toBe(120);
      expect(gitlab.requests.filter((request) => request.includes('/repository/tree'))).toEqual([tree(1), tree(2)]);
    }
  });

  it("reads a file's metadata as JSON where the browser hides GitLab's headers", async () => {
    const { a, repo } = await synced();
    gitlab.hideHeaders = true;
    await save(a, 'D1', 'uno');
    gitlab.requests.length = 0;

    expect(await a.driver.sync()).toMatchObject({ written: ['dagboards/D1.dgb'] });
    expect(gitlab.requests.slice(1, 3)).toEqual([
      `HEAD /projects/${PROJECT}/repository/files/dagboards/D1.dgb?ref=main`,
      `GET /projects/${PROJECT}/repository/files/dagboards/D1.dgb?ref=main`,
    ]);
    expect(tabsIn(repo, 'D1')).toEqual(['uno']);
  });

  it('stops a sync once GitLab refuses the token, and drops it', async () => {
    const repos = gitlab.repos();
    const a = tabOver(repos);
    await save(a, 'D1', 'one');
    await a.useRepo(gitlab.repo(PROJECT));
    await save(a, 'D1', 'two');
    gitlab.token = 'gitlab-token-2';
    clock.tick();

    expect((await rejection(a.driver.sync())).code).toBe(Code.UNAUTHENTICATED);
    expect(repos.signedIn('gitlab.com')).toBe(false);
    expect(await a.driver.status()).toMatchObject({ access: 'prompt' });
  });

  it("says the branch is protected when GitLab refuses a Developer's commit to it, and that the token needs more otherwise", async () => {
    const { a, repo } = await synced();
    const refusing = (message: string) => (request: Request) => (request.method === 'POST' && request.url.endsWith('/repository/commits')
      ? new Response(JSON.stringify({ message }), { status: 403, headers: { 'Content-Type': 'application/json' } })
      : undefined);
    await save(a, 'D1', 'Here');
    gitlab.fail = refusing('403 Forbidden - You are not allowed to push into this branch');
    clock.tick();

    const err = await rejection(a.driver.sync());
    expect(err).toMatchObject({ code: Code.PERMISSION_DENIED, message: expect.stringContaining(`The branch is protected in gitlab.com/${PROJECT}`) });
    expect(err.message).not.toContain('Developer role');
    expect(tabsIn(repo, 'D1')).toEqual(['one']);

    gitlab.fail = refusing('403 Forbidden');
    expect(await rejection(a.driver.sync())).toMatchObject({ code: Code.PERMISSION_DENIED, message: expect.stringContaining('at least the Developer role') });
  });
});

describe("Storage's methods for a GitLab project", () => {
  const serviceOf = (t: Tab, repos: Repos) => new StorageService(t.store, t.driver, undefined, repos).methods();

  it("takes a project in a group of groups, its default branch, and refuses one the token can't push to or a path with no group", async () => {
    const repos = gitlab.repos();
    repos.setToken('gitlab.com', undefined);
    const a = tabOver(repos);
    gitlab.repo(PROJECT, undefined, { branch: 'trunk' });
    gitlab.repo('team/locked', undefined, { push: false });
    const storage = serviceOf(a, repos);
    const code = async (request: unknown) => (await rejection(storage[STORAGE_USE_REPO](request))).code;

    expect(await code({ host: 'gitlab.com', path: PROJECT })).toBe(Code.PERMISSION_DENIED);
    await storage[STORAGE_REPO_TOKEN]({ host: 'gitlab.com', token: gitlab.token });
    expect(await code({ host: 'gitlab.com', path: 'team/locked' })).toBe(Code.PERMISSION_DENIED);
    expect(await code({ host: 'gitlab.com', path: 'dagboards' })).toBe(Code.INVALID_ARGUMENT);
    expect(await code({ host: 'gitlab.com', path: 'team/missing' })).toBe(Code.NOT_FOUND);

    expect(await storage[STORAGE_USE_REPO]({ host: 'gitlab.com', path: ` ${PROJECT}.git/ ` })).toMatchObject({
      location: 'folder', folder: `gitlab.com/${PROJECT}`, repo: { host: 'gitlab.com', path: PROJECT, branch: 'trunk' },
    });
    expect(gitlab.paths({ host: 'gitlab.com', path: PROJECT, branch: 'trunk' })).toContain('.dagboard/lock.json');
  });
});
