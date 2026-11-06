// A git library's commit that a dagboard pins, in the workspace's folder, in Chromium, whose
// windows can pick a folder. Until the app's picker offers a git library's bricks in another
// source's dagboard, the pin is made as the monoserver makes it, in Node: a dagboard built
// in the app with a brick of the workspace, exported, moves onto the same brick in a repo on a fake
// GitHub, which pins its commit, and the workspace comes back with it in another context, from a
// repo of its own fake GitHub that holds that backup's files.
// Kept in a folder, the workspace carries the commit's git objects there, and another context, whose
// GitHub answers nothing, keeps its workspace in a copy of that folder and computes the dagboard
// with the commit's code. The fixtures check that no request leaves the origin.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { EXPORT_BUNDLE, IMPORT_BUNDLE } from '@microquant/contracts/bundles';
import { pyprojectText } from '@microquant/contracts/repo-layout';
import { SOURCES_ADD } from '@microquant/contracts/sources';
import { createRouter } from '@microquant/monoserver/router';
import { GitSources } from '@microquant/monoserver/sources';
import { EmptyDriver, ObjectStore, OverlayDriver } from '@microquant/monoserver/store';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { FakeGitHub } from '@microquant/monoserver/repo-fakes';
import { expect, GIT_HOSTS, test, type FakeHosts } from './fixtures.ts';
import { chooseStorage, continueFirstSync, downloadData, encoded, openSettings, repoAnswer, restoreFromRepo, WORKSPACE_REPO } from './helpers.ts';

const FOLDER = 'workspace';
const REPO = 'github.com/ada/rates';
const COMMIT = 'e2e5'.repeat(10);
const PINNED = `${REPO}@${COMMIT}/fx.shout`;
// One line, since Monaco indents what's typed after a colon
const SHOUT = 'def handle(txt: str) -> str: return txt.upper() + "!"';
const PACK = '.dagboard/git/pinned.pack';
const LOCK = '.dagboard/lock.json';
const DAGBOARD = { org: '_root', name: '_private', objectType: 'mq.dagboard.Dagboard' };
const blobSha = (bytes: Uint8Array) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

/** Gives the folder the picker opens, in the origin's private file system, as folder.e2e.ts does. */
const pickFolder = (name: string) => {
  Object.assign(window, {
    showDirectoryPicker: async () => (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true }),
  });
};

/** The token of the fake GitHub that holds the repo a workspace comes back from. */
const TOKEN = 'e2e-token-of-ada-for-the-workspace-repo';

/**
 * A context whose GitHub answers nothing, with the requests it was sent; with `kept`, but for
 * WORKSPACE_REPO there, which the workspace can be kept in.
 */
async function offline(newContext: (options?: object) => Promise<import('@playwright/test').BrowserContext>, fakeHosts: FakeHosts, kept?: FakeGitHub) {
  const asked: string[] = [];
  const context = await newContext(await fakeHosts(GIT_HOSTS, (url, request, sent) => {
    const { href } = url;
    if (kept !== undefined && href.startsWith(`${GIT_HOSTS[0]}/repos/${WORKSPACE_REPO}`)) return repoAnswer(kept, url, request, sent);
    asked.push(href);
    return { status: 503, headers: { 'access-control-allow-origin': '*' }, body: 'GitHub is out of reach' };
  }));
  await context.addInitScript(pickFolder, FOLDER);
  return { page: await context.newPage(), asked };
}

/** The files of the picker's folder, by path. */
function folderFiles(page: Page): Promise<[string, number[]][]> {
  return page.evaluate(async (name) => {
    type Folder = FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemDirectoryHandle | FileSystemFileHandle]> };
    const files: [string, number[]][] = [];
    const list = async (folder: Folder, prefix: string) => {
      for await (const [entry, handle] of folder.entries()) {
        if (handle.kind === 'directory') await list(handle as Folder, `${prefix}${entry}/`);
        else files.push([`${prefix}${entry}`, Array.from(new Uint8Array(await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer()))]);
      }
    };
    await list((await (await navigator.storage.getDirectory()).getDirectoryHandle(name)) as Folder, '');
    return files.sort(([a], [b]) => (a < b ? -1 : 1));
  }, FOLDER);
}

/** Writes the files, by path, into the picker's folder, making the folders on the way. */
function writeToFolder(page: Page, files: [string, number[]][]): Promise<void> {
  return page.evaluate(
    async ([name, files]) => {
      const top = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
      for (const [path, bytes] of files) {
        const parts = path.split('/');
        let folder = top;
        for (const part of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(part, { create: true });
        const writable = await (await folder.getFileHandle(parts.at(-1)!, { create: true })).createWritable();
        await writable.write(new Uint8Array(bytes));
        await writable.close();
      }
    },
    [FOLDER, files] as const,
  );
}

/**
 * The backup, moved onto the repo's brick: the monoserver, in Node, imports it, adds ada/rates from
 * a fake GitHub whose main branch holds the workspace's brick as `fx/shout.py`, with its metadata,
 * saves the dagboard on that brick, which pins its commit, and exports the workspace again.
 */
async function pinnedBackup(backup: Uint8Array): Promise<Uint8Array> {
  const exported = unzipSync(backup);
  const files = new Map([
    ['pyproject.toml', encoded(pyprojectText('rates'))],
    ['rates/fx/shout.py', exported['workspace/shout.py']!],
    ['.dagboard/bricks/fx/shout.json', exported['.dagboard/bricks/shout.json']!],
  ]);
  const api = `${GIT_HOSTS[0]}/repos/ada/rates`;
  const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
  const fetch = async (url: string): Promise<Response> => {
    const raw = `${GIT_HOSTS[1]}/ada/rates/${COMMIT}/`;
    const bytes = url.startsWith(raw) ? files.get(url.slice(raw.length)) : undefined;
    if (bytes !== undefined) return new Response(bytes.slice(), { headers: { 'content-length': String(bytes.length) } });
    if (url === api) return json({ default_branch: 'main' });
    if (url === `${api}/commits/main`) return new Response(COMMIT);
    if (url === `${api}/git/trees/${COMMIT}?recursive=1`) {
      return json({ truncated: false, tree: [...files].map(([path, bytes]) => ({ path, type: 'blob', mode: '100644', sha: blobSha(bytes), size: bytes.length })) });
    }
    return new Response('{"message":"Not Found"}', { status: 404 });
  };
  const store = new ObjectStore({ driver: new OverlayDriver(new EmptyDriver()), persist: async () => false });
  const git = new GitSources({ git: { fetch }, hosts: () => ({ hosts: new Map(), close: () => {} }) });
  const router = createRouter({ store, sourceDrivers: [git] });
  const context = { metadata: {}, signal: new AbortController().signal };
  const call = (method: string, body: unknown) => router.unary(method, body, context);
  try {
    await call(IMPORT_BUNDLE, { bundle: backup, conflicts: 'replace' });
    await call(SOURCES_ADD, { kind: 'git', repo: `https://${REPO}` });
    const { object } = (await call('mq.object_store.SimpleObjectStore/GetObject', { objectRef: { bucket: DAGBOARD, ref: { objectId: 'Shouting' } } })) as {
      object: { dag: { nodes: Record<string, { function?: { functionId: string } }> } };
    };
    for (const node of Object.values(object.dag.nodes)) {
      if (node.function?.functionId === '_private/shout') node.function.functionId = `${REPO}/fx.shout`;
    }
    await call('mq.object_store.SimpleObjectStore/PutObject', { bucket: DAGBOARD, objectId: 'Shouting', object });
    return (await call(EXPORT_BUNDLE, {})) as Uint8Array;
  } finally {
    store.close();
  }
}

test("in Chromium, a dagboard's pinned commit goes with the workspace's folder, and computes in another context that opens it with GitHub out of reach", async ({ newContext, fakeHosts, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', "Only Chromium's windows can pick a folder");
  const first = await offline(newContext, fakeHosts);
  let page = first.page;

  // The workspace's brick, and a new dagboard of an input, the brick, and a chart of its answer
  await page.goto('/bricks/_new');
  const code = page.getByRole('textbox', { name: 'Code editor' });
  await code.waitFor({ state: 'attached' });
  await code.focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(SHOUT);
  await page.getByRole('button', { name: 'Save' }).click();
  const naming = page.getByRole('dialog', { name: 'Save Logic Brick' });
  await naming.getByRole('textbox', { name: 'Name' }).fill('shout');
  await naming.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/bricks\/shout/);

  await page.goto('/dagboards/_new');
  await page.locator('[data-first-app="offer"]').getByRole('button', { name: 'Not now' }).click();
  await page.locator('[data-tip-set="dagboard-edit"]').getByRole('button', { name: "Don't show tips" }).click();
  const plus = page.locator('[data-tour="dagboard-add-floating"]');
  const menu = page.locator('[data-tour="dagboard-add-menu"]').getByRole('menuitem');
  const editor = page.getByRole('dialog').filter({ has: page.locator('[data-tour="node-editor-save-button"]') });
  const link = async (slot: string, source: string | RegExp) => {
    await editor.locator(`[data-tour="input-slot-connector-${slot}"]`).click();
    await page.getByRole('option', { name: source }).click();
  };
  const save = async () => {
    await editor.locator('[data-tour="node-editor-save-button"]').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await plus.click();
  await menu.filter({ hasText: 'Input Brick' }).click();
  await page.locator('[data-tour="input-widget-card-text-input"]').click();
  await editor.getByPlaceholder('Label').fill('Words');
  await save();
  await plus.click();
  await menu.filter({ hasText: 'Logic Brick' }).click();
  await page.getByRole('dialog', { name: 'Select Logic Brick' }).getByPlaceholder('Logic Brick ID').fill('shout');
  await page.getByRole('option', { name: /shout/ }).click();
  await link('txt', 'Words');
  await save();
  await plus.click();
  await page.locator('[data-tour="dagboard-add-viz"]').click();
  await page.locator('[data-tour="input-widget-card-text-output"]').click();
  await editor.getByPlaceholder('Label').fill('Shout');
  await link('', /shout/);
  await save();
  await page.getByRole('group', { name: 'Unsaved changes' }).getByRole('button', { name: 'Save' }).click();
  await page.locator('input[data-tour="save-dashboard-name-input"]').fill('Shouting');
  await page.locator('[data-tour="save-dashboard-form-save-button"]').click();
  await expect(page).toHaveURL(/\/dagboards\/Shouting/);

  // Exported, moved onto the repo's brick, which pins its commit, and restored
  await page.goto('/dagboards');
  const download = testInfo.outputPath('workspace.zip');
  await (await downloadData(page)).saveAs(download);
  const backup = await pinnedBackup(new Uint8Array(readFileSync(download)));
  // in another context, whose GitHub answers nothing but the repo that holds the backup's files
  const kept = new FakeGitHub();
  kept.token = TOKEN;
  const restored = await offline(newContext, fakeHosts, kept);
  page = restored.page;
  await restoreFromRepo(page, kept, unzipSync(backup), TOKEN);

  // Kept in a folder, which carries the commit's git objects, with its tree in the lock
  await openSettings(page, 'sidebar');
  await chooseStorage(page, 'Folder on this device');
  await page.getByRole('button', { name: 'Choose folder' }).click();
  await expect(page.getByTestId('storage-location')).toHaveText(FOLDER);
  await continueFirstSync(page);
  await expect(page.getByTestId('storage-folder')).toContainText('Last synced');
  const files = await folderFiles(page);
  const file = (path: string) => new TextDecoder().decode(new Uint8Array(files.find(([name]) => name === path)![1]));
  expect(files.map(([path]) => path)).toEqual(expect.arrayContaining(['dagboards/Shouting.dgb', PACK]));
  // Its dagboard names the brick by its library, which the lock gives the commit
  expect(file('dagboards/Shouting.dgb')).toContain('"rates/fx.shout"');
  expect(file('dagboards/Shouting.dgb')).not.toContain(PINNED);
  expect(JSON.parse(file(LOCK)).commits).toEqual([{ repo: REPO, commit: COMMIT, tree: expect.stringMatching(/^[0-9a-f]{40}$/), library: 'rates' }]);

  // Another context, whose GitHub answers nothing too, keeps its workspace in a copy of the folder
  const second = await offline(newContext, fakeHosts);
  const other = second.page;
  await other.goto('/dagboards');
  await writeToFolder(other, files);
  await openSettings(other, 'sidebar');
  await chooseStorage(other, 'Folder on this device');
  await other.getByRole('button', { name: 'Choose folder' }).click();
  await continueFirstSync(other);
  await expect(other.getByTestId('storage-folder')).toContainText('Last synced');
  await other.keyboard.press('Escape');

  // The dagboard computes there with the commit's code, which nothing read from GitHub
  await other.goto('/dagboards/Shouting');
  const words = other.getByRole('textbox', { name: 'Words' });
  await words.fill('again');
  await words.press('Enter');
  await expect(other.locator('[data-tour^="viz-widget-"]').filter({ hasText: 'Shout' })).toContainText('AGAIN!');
  expect(first.asked).toEqual([]);
  expect(restored.asked).toEqual([]);
  expect(second.asked).toEqual([]);
});
