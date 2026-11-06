// Pages that lay out side by side on a wide screen, at a phone's 390 px: a Logic Brick's page
// stacks its code above its inputs and outputs, each the screen's width, and the Keyboard
// shortcuts page lists its keys, rather than a table of four columns that German's longer words
// push past the screen's edge. In edit mode the tips' sheet and the + floating above it don't
// cover each other's buttons. Share's PDF tab shows its paper and both orientations in full.
// A report's layout keeps its paper's width, and scrolls sideways to show all of its page.
import type { Page } from '@playwright/test';
import { LOCALE_KEY } from '../src/locale-key.ts';
import { expect, openSample, test } from './fixtures.ts';

const PHONE = { width: 390, height: 844 };
const BRICK = '/microquant/brickutils/bricks/txt.uppercase';

/** Chooses German before the app's first page loads. */
async function inGerman(page: Page): Promise<void> {
  await page.context().addInitScript(
    ([key, choice]) => localStorage.getItem(key) === null && localStorage.setItem(key, choice),
    [LOCALE_KEY, JSON.stringify({ language: 'de', formats: null, timeZone: null })] as const,
  );
}

/** Whether nothing on the page sticks out past the screen's right edge, nor scrolls the page sideways. */
async function fitsTheScreen(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
}

test("at 390 px a brick's code, inputs and outputs stack, each the screen's width", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(BRICK);
  const code = page.locator('[data-panel-id="code-panel"]');
  const inputs = page.locator('[data-panel-id="inputs-panel"]');
  const outputs = page.locator('[data-panel-id="outputs-panel"]');
  await expect(page.locator('[data-tour="monaco-editor"]')).toBeVisible();
  await expect(inputs).toBeVisible();

  const [codeBox, inputsBox, outputsBox] = await Promise.all([code, inputs, outputs].map(async (panel) => (await panel.boundingBox())!));
  for (const box of [codeBox!, inputsBox!, outputsBox!]) {
    // The screen's width less the page's gutters
    expect(box.width).toBeGreaterThanOrEqual(PHONE.width - 48);
    expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width);
  }
  expect(inputsBox!.y).toBeGreaterThan(codeBox!.y + codeBox!.height - 1);
  expect(outputsBox!.y).toBeGreaterThan(inputsBox!.y + inputsBox!.height - 1);
  await fitsTheScreen(page);
});

test('at 390 px in German the Keyboard shortcuts page lists each key with its action and description, all on the screen', async ({ page }) => {
  await inGerman(page);
  await page.setViewportSize(PHONE);
  await page.goto('/shortcuts');
  const keys = page.getByRole('article').getByRole('listitem');
  await expect(keys.first()).toBeVisible();
  await expect(page.getByRole('article').getByRole('table')).toHaveCount(0);
  await expect(keys.filter({ hasText: '⌘ + S' })).toContainText('Speichern');

  for (const right of await keys.evaluateAll((shown) => shown.map((key) => key.getBoundingClientRect().right))) {
    expect(right).toBeLessThanOrEqual(PHONE.width);
  }
  await fitsTheScreen(page);
});

test("at 390 px Share's PDF tab shows both orientations in full, inside the dialog", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSample(page, 'co2-at-mauna-loa');
  await page.locator('[data-tour="dagboard-toolbar-share"]').click();
  await page.locator('[data-tour="share-dialog-pdf"]').click();
  const orientation = page.locator('[data-tour="pdf-dialog-orientation"]');
  await expect(orientation).toBeVisible();
  const dialog = (await page.getByRole('dialog').boundingBox())!;
  const control = (await orientation.boundingBox())!;
  for (const label of ['Landscape', 'Portrait']) {
    const box = (await orientation.getByText(label, { exact: true }).boundingBox())!;
    expect(box.x + box.width, label).toBeLessThanOrEqual(control.x + control.width);
  }
  expect(control.x + control.width).toBeLessThanOrEqual(dialog.x + dialog.width);
  await fitsTheScreen(page);
});

test("at 390 px in edit mode each tip's buttons can be tapped, with the + above the tips' sheet", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSample(page, 'correlation-analysis');
  await page.locator('[data-tour="dagboard-toolbar-edit"]').click();
  const sheet = page.locator('[data-tip-set="dagboard-edit"]');
  await expect(sheet).toBeVisible();
  const add = page.locator('[data-tour="dagboard-add-floating"]');
  for (;;) {
    // No button is covered: each is what shows at its own middle
    await expect
      .poll(() =>
        sheet.getByRole('button').evaluateAll((buttons) =>
          buttons
            .filter((button) => {
              const box = button.getBoundingClientRect();
              const shown = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
              return !button.contains(shown);
            })
            .map((button) => `${button.textContent} under ${document.elementFromPoint(button.getBoundingClientRect().x + 4, button.getBoundingClientRect().y + 4)?.outerHTML.slice(0, 80)}`),
        ),
      )
      .toEqual([]);
    const [plus, top] = [(await add.boundingBox())!, (await sheet.boundingBox())!];
    expect(plus.y + plus.height).toBeLessThanOrEqual(top.y);
    const next = sheet.getByRole('button', { name: 'Next' });
    if ((await next.count()) === 0) break;
    await next.click();
  }
});

test("at 390 px a report's layout scrolls sideways to its page's right edge", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSample(page, 'co2-at-mauna-loa');
  await page.locator('[data-tour="dagboard-toolbar-share"]').click();
  await page.locator('[data-tour="share-dialog-pdf"]').click();
  await page.locator('[data-tour="pdf-dialog-edit-report"]').click();
  await expect(page.getByRole('button', { name: 'Page Setup' })).toBeVisible();
  // The report's page keeps its paper's width, wider than the screen
  const report = page.locator('[data-tour="output-panel-0"]');
  await expect(report).toBeVisible();
  expect((await report.boundingBox())!.width).toBeGreaterThan(PHONE.width);

  // The dagboard's scroll area scrolls sideways to bring the page's right edge into view
  const viewport = page.locator('.mantine-ScrollArea-viewport:has(> div > #dashboard-root)');
  await viewport.evaluate((scroller) => scroller.scrollTo({ left: scroller.scrollWidth }));
  await expect.poll(() => viewport.evaluate((scroller) => scroller.scrollLeft)).toBeGreaterThan(0);
  const { right } = await report.evaluate((panel) => panel.getBoundingClientRect());
  expect(right).toBeLessThanOrEqual(PHONE.width);
  expect(right).toBeGreaterThan(PHONE.width / 2);
  await fitsTheScreen(page);
});
