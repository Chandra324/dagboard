// Subscribe on the release, which offers no sign-in, and whose legal list has no
// cancellation and withdrawal document yet: Pro & Enterprise shows Individual coming
// soon and Pro and Enterprise by invitation, with no Subscribe, sign-in or request for an
// invite, and Settings has no Account section, so nothing is offered before that document exists. The fixtures check that no request leaves the app's origin, so the
// page calls no account service, Firebase or Stripe. The flows themselves, against fakes, are in
// test/billing.test.tsx and the account service's and the billing service's tests, on a fake of Stripe.
import { expect, test } from './fixtures.ts';

test('Pro & Enterprise offers no Subscribe, and Settings no account, before the withdrawal document exists', async ({ page }) => {
  await page.goto('/pro');
  await expect(page.getByRole('heading', { level: 1, name: 'Intelligible AI Data Apps' })).toBeVisible();
  const tiers = page.locator('[data-tier]');
  await expect(tiers).toHaveCount(3);
  await expect(tiers.nth(0).getByText('Coming soon', { exact: true })).toBeVisible();
  for (const tier of (await tiers.all()).slice(1)) {
    await expect(tier.getByText('By invitation', { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Open now')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Subscribe|Sign in|Request an invite/ })).toHaveCount(0);
  await expect(page.locator('[data-subscribe]')).toHaveCount(0);
  await expect(page.locator('[data-request] button')).toHaveCount(0);

  await page.getByTestId('sidebar').getByRole('button', { name: 'Settings', exact: true }).click();
  const sections = page.getByRole('navigation', { name: 'Settings sections' }).locator('[data-section]');
  await expect(sections.first()).toBeVisible();
  expect(await sections.locator('.mantine-NavLink-label').allTextContents()).not.toContain('Account');
  await expect(page.locator('[data-section="account"]')).toHaveCount(0);
});
