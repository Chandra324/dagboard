// The workspace's backup on the release, in each browser and a new, empty context: Download your
// data, in Settings' Privacy, downloads the workspace as a .zip named for the day, whose files name
// runtimes as the user reads them and no stored id. Storage keeps the workspace and syncs it, with
// no export, restore or import: a workspace comes back from the repo or folder it's kept in. The
// fixtures check that no request leaves the origin.
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { expect, openSample, test } from './fixtures.ts';
import { downloadData, openSettings, PRICES } from './helpers.ts';

test("the workspace downloads from Settings' Privacy as a .zip of its files, and Storage offers no export, restore or import", async ({ page }, testInfo) => {
  await openSample(page, PRICES);
  await page.goto('/dagboards');
  await openSettings(page, 'sidebar');
  const storage = page.getByTestId('settings-section');
  await expect(storage.getByTestId('storage-choice')).toBeVisible();
  for (const name of ['Export workspace', 'Restore from a backup', 'Import from a repo or folder…']) {
    await expect(storage.getByRole('button', { name })).toHaveCount(0);
  }
  await page.keyboard.press('Escape');

  const download = await downloadData(page);
  expect(download.suggestedFilename()).toMatch(/^workspace-\d{4}-\d{2}-\d{2}\.zip$/);
  const bundle = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(bundle);
  // Its files name runtimes as the user reads them, and no stored id
  const files = unzipSync(readFileSync(bundle));
  expect(files['dagboards/Prices and indicators.dgb']).toBeDefined();
  const lock = JSON.parse(new TextDecoder().decode(files['.dagboard/lock.json'])) as { runtimes: { id: string }[] };
  expect(lock.runtimes.map(({ id }) => id)).toContain('microquant/pyodide');
  for (const [path, bytes] of Object.entries(files)) {
    expect(new TextDecoder().decode(bytes), path).not.toMatch(/_private|_root/);
  }
});
