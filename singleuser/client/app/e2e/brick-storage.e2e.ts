// What a brick can reach of the browser's storage: the workspace is the origin's IndexedDB,
// and the origin's private file system (OPFS) keeps a folder's handles, so a brick, whatever its
// source, must reach neither. The probe is a brick the user writes in the editor: it asks for both
// from Python's `js` module, in a task of the worker's own, since both answer with promises, and a
// second run gives what the first found.
import type { Page } from '@playwright/test';
import { expect, openSample, test } from './fixtures.ts';

// The probe's Python, which the brick runs with exec: one line in the editor, since Monaco indents
// what follows a typed line break
const PROBE = [
  'import asyncio, js',
  'async def probe():',
  '    out = []',
  '    try:',
  '        dbs = await js.indexedDB.databases()',
  "        out.append('indexedDB: ' + ','.join(sorted(d.name for d in dbs)))",
  '    except Exception as e:',
  "        out.append('indexedDB: denied, ' + type(e).__name__)",
  '    try:',
  '        root = await js.navigator.storage.getDirectory()',
  "        out.append('opfs: ' + ','.join(sorted([k async for k in root.keys()])))",
  '    except Exception as e:',
  "        out.append('opfs: denied, ' + type(e).__name__)",
  "    js.globalThis.mqProbe = '; '.join(out)",
  "found = getattr(js.globalThis, 'mqProbe', None)",
  'if found is None:',
  '    asyncio.ensure_future(probe())',
  "result = 'probe: ' + (found or 'pending')",
].join('\\n');

const BRICK = `def handle() -> str: ns = {}; exec("${PROBE}", ns); return ns['result']`;

/** Saves the probe as a brick of the workspace's, and runs it until it gives what it found. */
async function probe(page: Page): Promise<string> {
  await page.goto('/bricks/_new');
  const editor = page.getByRole('textbox', { name: 'Code editor' });
  // Attached rather than visible, since Monaco's text area has no size in Firefox
  await editor.waitFor({ state: 'attached' });
  await editor.focus();
  // Monaco takes the platform from the user agent, which is a Mac's in Playwright's WebKit on any system
  const mac = await page.evaluate(() => navigator.userAgent.includes('Macintosh'));
  await page.keyboard.press(mac ? 'Meta+A' : 'Control+A');
  await page.keyboard.insertText(BRICK);
  await page.getByRole('button', { name: 'Save' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save Logic Brick' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill('probe');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/bricks\/probe/);

  const answer = page.getByRole('main').getByText(/^probe: /);
  const run = page.getByRole('button', { name: 'Run' });
  // The first run starts Python, and asks
  await run.click();
  await expect(answer).toBeVisible();
  await expect(async () => {
    await run.click();
    await expect(answer).not.toHaveText('probe: pending', { timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  return (await answer.textContent()) ?? '';
}

test("a brick reaches neither the workspace's IndexedDB nor the origin's private file system", async ({ page }) => {
  // A sample, so the workspace's database is there to find
  await openSample(page, 'prices-and-indicators');
  const found = await probe(page);
  console.log(`What a brick found: ${found}`);
  expect(found).toMatch(/indexedDB: denied, /);
  expect(found).toMatch(/opfs: denied, /);
  expect(found).not.toContain('microquant');
});
