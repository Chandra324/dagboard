// Replace brick… on the release, in its own browser and a new, empty context: a sample's
// `examples` brick swapped for a variant whose input has another name, run, saved and reloaded,
// with no copy of the brick into the workspace offered. The fixtures check that no request
// leaves the origin.
import type { Page } from '@playwright/test';
import { computed, expect, openSample, test } from './fixtures.ts';
import { opened, showView } from './helpers.ts';

const POSITIONS = 'positions-from-a-file';

// The variant: the library's brick, whose DataFrame input is called frame. Two lines with no
// indent, since Monaco indents what follows a line break, inserted as one text: a typed Enter can
// take a suggestion Monaco offers late instead, which joins the lines
const VARIANT = [
  'import pandas as pd; from examples.utils.df.convert_to_ts import handle as convert',
  'def handle(frame: pd.DataFrame, ts_col: str, val_cols: [str]) -> pd.Series: return convert(frame, ts_col, val_cols)',
].join('\n');

/** Saves the variant as a brick of the workspace's, positions.as_series. */
async function saveVariant(page: Page): Promise<void> {
  await page.goto('/bricks/_new');
  const editor = page.getByRole('textbox', { name: 'Code editor' });
  // Attached rather than visible, since Monaco's text area has no size in Firefox
  await editor.waitFor({ state: 'attached' });
  await editor.focus();
  // Monaco takes the platform from the user agent, which is a Mac's in Playwright's WebKit on any system
  const mac = await page.evaluate(() => navigator.userAgent.includes('Macintosh'));
  await page.keyboard.press(mac ? 'Meta+A' : 'Control+A');
  await page.keyboard.insertText(VARIANT);
  await page.getByRole('button', { name: 'Save' }).click();
  // Once open, since WebKit lost the click on its Save as it moved in
  const dialog = await opened(page.getByRole('dialog', { name: 'Save Logic Brick' }));
  await dialog.getByRole('textbox', { name: 'Name' }).fill('positions.as_series');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/bricks\/positions\.as_series/);
}

/** Opens Replace brick… on the graph's box 3, the brick that turns the file's columns into series, in edit mode. */
async function replaceBox3(page: Page) {
  await page.locator('[data-tour="dagboard-toolbar-edit"]').click();
  await showView(page, 'Graph');
  await page.locator('[data-tour="dagboard-graph-pane"] [data-box-place="3"]').click({ button: 'right' });
  await page.getByText('Replace brick…').click();
  return page.getByRole('dialog', { name: 'Replace brick' });
}

/** Saves the dagboard under its name, reloads it, and waits for its run, where box 3, the brick `name`, and the PnL's chart are done, with no error. */
async function saveAndRun(page: Page, name: string): Promise<void> {
  await page.getByRole('group', { name: 'Unsaved changes' }).getByRole('button', { name: 'Save' }).click();
  await page.locator('[data-tour="save-dashboard-form-save-button"]').click();
  await expect(page.getByRole('group', { name: 'Unsaved changes' })).toHaveCount(0);
  await page.reload();
  await computed(page);
  await expect(page.locator('[data-tour="dagboard-error-details-button"]')).toHaveCount(0);
  await showView(page, 'Graph');
  await expect(page.getByRole('button', { name: `${name}, Logic Brick, Done`, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Net, today and overnight PnL, Chart, Done', exact: true })).toBeVisible();
}

test("a sample's examples brick swaps for a variant with a renamed input, with no copy of it offered, run, saved and reloaded", async ({ page }) => {
  await openSample(page, POSITIONS);
  const dagboard = page.url();
  await saveVariant(page);
  await page.goto(dagboard);
  await page.locator('#snapshot-shown').waitFor({ state: 'attached' });
  await page.locator('[data-tip-set="dagboard-view"]').getByRole('button', { name: "Don't show tips" }).click();

  // The app copies no brick between sources, so the dialog offers none; the variant takes the
  // DataFrame on frame, the only input of its type, and every other slot keeps what it had
  const dialog = await replaceBox3(page);
  await expect(dialog.getByTestId('replace-copy')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: /^Copy into/ })).toHaveCount(0);
  await dialog.getByPlaceholder('Pick a brick').fill('as_series');
  await expect(page.getByText('Your own copy')).toHaveCount(0);
  await page.getByRole('option', { name: /positions\.as_series · 4 of 4 slots map/ }).click();
  await expect(dialog.getByRole('combobox', { name: 'Where df goes' })).toHaveValue('frame (dataframe)');
  await expect(dialog.getByTestId('replace-row-inputs-df')).toContainText('Keeps its wire from');
  await expect(dialog.getByTestId('replace-row-inputs-val_cols')).toContainText('Keeps its test value');
  await dialog.getByRole('button', { name: 'Replace', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-tour="dagboard-graph-pane"] [data-box-place="3"]')).toContainText('as_series');
  await saveAndRun(page, 'as_series');
});
