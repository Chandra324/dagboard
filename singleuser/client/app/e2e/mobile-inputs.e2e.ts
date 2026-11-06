// A dagboard's inputs on a phone or a tablet, as Playwright's device presets open it: a
// phone upright has them in a drawer, which the header's button opens, and a phone in landscape or
// a tablet, whose wide screen hides the header, shows them in the panel above the charts. A
// source's preview on a phone has the button too (repos.e2e.ts).
import { expect, openSample, test } from './fixtures.ts';
import { device, PRICES } from './helpers.ts';

for (const name of ['iPhone 15 Pro Max landscape', 'Galaxy Tab S4 landscape']) {
  test(`a dagboard's inputs show in its panel on a wide mobile screen: ${name}`, async ({ newContext, browserName }) => {
    const page = await (await newContext(device(name, browserName))).newPage();
    await openSample(page, PRICES);
    await expect(page.locator('[data-tour="dagboard-inputs"]').getByRole('textbox', { name: 'Symbol' })).toHaveValue('SIM');
    await expect(page.getByRole('button', { name: 'Open the inputs' })).toHaveCount(0);
  });
}

test("a dagboard's inputs are in a drawer that the header's button opens on a phone upright", async ({ newContext, browserName }) => {
  const page = await (await newContext(device('iPhone 15 Pro Max', browserName))).newPage();
  await openSample(page, PRICES);
  await expect(page.locator('[data-tour="dagboard-inputs"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open the inputs' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Symbol' })).toHaveValue('SIM');
});
