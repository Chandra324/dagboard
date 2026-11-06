// The samples' selection links: in each, what the viewer selects in one chart or table is an
// input of the bricks behind others, which compute again for it, and clearing it shows them all
// again. Portfolio and PnL's Drill Down Table drills into a manager, Euro exchange rates' tree picks
// a currency, and a range dragged across CO2 at Mauna Loa's first chart or Prices and indicators'
// price chart is the window of its decomposition or summary, until Reset zoom.
import type { Locator, Page } from '@playwright/test';
import { computed, expect, openSample, test } from './fixtures.ts';

// The widget with this title, or a title it has in it
const widget = (page: Page, title: string | RegExp): Locator =>
  page.locator('[data-tour^="viz-widget-"]').filter({ has: page.getByRole('heading', { name: title }) });

// Opens a sample once it has computed, its first-use tips put away
async function open(page: Page, file: string): Promise<void> {
  await openSample(page, file);
  await computed(page);
  await page.locator('[data-tip-set="dagboard-view"]').getByRole('button', { name: "Don't show tips" }).click();
}

// No brick failed in the runs so far
async function noErrors(page: Page): Promise<void> {
  await expect(page.getByText("Couldn't compute the dagboard")).toHaveCount(0);
  await expect(page.locator('[data-tour="dagboard-error-details-button"]')).toHaveCount(0);
}

// Drags across the middle of a chart's plot, from 50 % to 70 % of its width, or to `to`, which selects
// that range: the box an ECharts chart marks as its plot
async function dragAcross(chart: Locator, to = 0.7): Promise<void> {
  const box = (await chart.locator('[data-chart-plot]').first().boundingBox())!;
  const y = box.y + box.height / 2;
  await chart.page().mouse.move(box.x + box.width * 0.5, y);
  await chart.page().mouse.down();
  await chart.page().mouse.move(box.x + box.width * to, y, { steps: 10 });
  await chart.page().mouse.up();
}

// The first time of the data range a chart's accessible description gives, as the Line Chart's on
// ECharts does, in "Data ranges from 2015-06-01 00:00:00 to …"
const dataRange = async (chart: Locator): Promise<string> => /Data ranges from (\S+)/.exec(await chart.ariaSnapshot())?.[1] ?? '';

test("Portfolio and PnL's positions table drills into a manager, whose PnL, risk and sunburst show, and shows them all again", async ({ page }) => {
  await open(page, 'portfolio-and-pnl');
  const selection = widget(page, /^Selection$/);
  const table = widget(page, 'Positions: click a row');
  const risk = widget(page, "Each position's contribution");
  await expect(selection.getByText('All positions')).toBeVisible();
  await expect(risk.getByText('Johnson').first()).toBeVisible();

  // Smith's group, the table's second, though the table's second row is Johnson's
  await table.getByRole('row').filter({ hasText: /^Smith/ }).click();
  await expect(selection.getByText('Smith', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(risk.getByText('Smith').first()).toBeVisible();
  await expect(risk.getByText('Johnson')).toHaveCount(0);
  // Its groups' totals are in the columns' formats
  await expect(table.getByRole('row').filter({ hasText: /^Smith/ })).toContainText(/\d{1,3}(,\d{3})+/);

  // A second click clears the selection
  await table.getByRole('row').filter({ hasText: /^Smith/ }).click();
  await expect(selection.getByText('All positions')).toBeVisible({ timeout: 60_000 });
  await expect(risk.getByText('Johnson').first()).toBeVisible();
  await noErrors(page);
});

test("Euro exchange rates' tree picks the currency whose rates and correlations show", async ({ page }) => {
  await open(page, 'euro-exchange-rates');
  const tree = widget(page, 'Closest pairs');
  const history = widget(page, 'Units per euro of the currency clicked');
  // The Line Chart's legend, a button for each line
  const legend = history.getByRole('group', { name: 'Show or hide series' }).getByRole('button');
  // The first currency until one is clicked
  await expect(legend).toHaveText(['AUD']);

  // The tree draws on a canvas, where its node's button over it marks where to click
  await tree.getByRole('button', { name: 'USD', exact: true }).scrollIntoViewIfNeeded();
  const usd = (await tree.getByRole('button', { name: 'USD', exact: true }).boundingBox())!;
  await page.mouse.click(usd.x + usd.width / 2, usd.y + usd.height / 2);
  await expect(legend).toHaveText(['USD'], { timeout: 60_000 });
  await noErrors(page);
});

for (const { file, chart, linked } of [
  { file: 'co2-at-mauna-loa', chart: 'drag across it to decompose a range', linked: 'The range selected above, or the last 10 years' },
  { file: 'prices-and-indicators', chart: 'drag across it to summarize a range', linked: 'The range selected, or the whole period' },
]) {
  test(`${file}: a range dragged across its chart is the window of the one linked to it, until Reset zoom`, async ({ page }) => {
    await open(page, file);
    const source = widget(page, chart);
    const target = widget(page, linked);
    // A chart's data range, or a table's days
    const shown = async (): Promise<string> =>
      (await target.locator('[_echarts_instance_]').count()) ? dataRange(target) : ((await target.getByRole('row').filter({ hasText: /^Days/ }).textContent()) ?? '');
    await expect.poll(shown).not.toBe('');
    const whole = await shown();

    await dragAcross(source);
    await expect.poll(shown, { timeout: 60_000 }).not.toBe(whole);
    await noErrors(page);

    await source.getByRole('button', { name: 'Reset zoom' }).click();
    await expect.poll(shown, { timeout: 60_000 }).toBe(whole);
    await noErrors(page);
  });
}

// A range too short to decompose: the widgets it leaves empty say why, as the brick does,
// and which brick, and their Reset zoom, as the chart's own, shows the last 10 years again
test("co2-at-mauna-loa: a range too short to decompose says why in the widgets below, whose Reset zoom brings them back", async ({ page }) => {
  await open(page, 'co2-at-mauna-loa');
  const source = widget(page, 'drag across it to decompose a range');
  const target = widget(page, 'The range selected above, or the last 10 years');
  await expect.poll(() => dataRange(target)).not.toBe('');
  const whole = await dataRange(target);

  // About 1 % of the 67 years, some 8 months, short of the 24 the decomposition needs
  await dragAcross(source, 0.51);
  const message = target.locator('[data-tour="widget-error"]');
  await expect(message).toContainText(/the window from \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d has \d+ values; it needs two periods, 24, or more\. Select a longer range\./, { timeout: 60_000 });
  await expect(message).toContainText('seasonal_decomposition');
  // Its text alone, as the card above has it too: the stack trace stays in the details
  await expect(message).not.toContainText('ValueError');
  await expect(page.getByText('Select a longer range.(line')).toHaveCount(0);
  await expect(page.locator('[data-tour="dagboard-error-clear-selection"]')).toHaveText('Reset zoom');

  await message.getByRole('button', { name: 'Reset zoom' }).click();
  await expect.poll(() => dataRange(target), { timeout: 60_000 }).toBe(whole);
  await expect(source.getByRole('button', { name: 'Reset zoom' })).toHaveCount(0);
  await noErrors(page);
});
