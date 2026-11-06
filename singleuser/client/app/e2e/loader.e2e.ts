// The branded loader: index.html's splash shows from the first paint, in the system's
// scheme, and the page, or a pending screen that takes it over, replaces it, so no frame is blank,
// has two loaders or has the bars. Each frame is what the page has when its animation frame runs,
// just before it paints. In a box too narrow for the wordmark, it draws the app's symbol.
// At a page other than the home: a first visit's home paints its prerendered copy instead.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// Playwright's Firefox drops a context's dark colorScheme once a page loads a cross-origin isolated
// origin, as the app's is, so Firefox's own setting gives this file's Firefox the dark scheme, which
// the frames don't depend on. The other browsers ignore it
test.use({ launchOptions: { firefoxUserPrefs: { 'layout.css.prefers-color-scheme.content-override': 0 } } });

/** A page with the splash: About, which the sidebar shows with. The gallery's path is the site's static page. */
const PAGE = '/about';

interface Frame {
  splash: boolean;
  loaders: number;
  bars: boolean;
  page: boolean;
}

declare global {
  interface Window {
    e2eFrames?: Frame[];
  }
}

/** Records each frame of the page, from its first, until it has shown the sidebar for a while. */
async function recordFrames(page: Page) {
  await page.addInitScript(() => {
    const frames: Frame[] = [];
    window.e2eFrames = frames;
    const record = () => {
      if (document.body) {
        frames.push({
          splash: document.getElementById('mq-brand-splash') !== null,
          // The loaders that show: each box has the wordmark's and the symbol's, and shows one
          loaders: [...document.querySelectorAll('.mq-brand-loader')].filter((loader) => loader.getClientRects().length > 0).length,
          bars: document.querySelector('svg[viewBox="0 0 135 140"]') !== null,
          page: document.querySelector('[data-testid="sidebar"], [data-testid="sidebar-rail"]') !== null,
        });
      }
      if (frames.filter((frame) => frame.page).length < 30) {
        requestAnimationFrame(record);
      }
    };
    requestAnimationFrame(record);
  });
}

test('the splash shows from the first paint until the page, with no blank frame and no second loader', async ({ page }) => {
  await recordFrames(page);
  await page.goto(PAGE);
  await expect(page.getByTestId('sidebar')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.e2eFrames!.filter((frame) => frame.page).length)).toBeGreaterThanOrEqual(30);
  const frames = await page.evaluate(() => window.e2eFrames!);

  expect(frames[0]).toMatchObject({ splash: true, loaders: 1 });
  // Every frame has the splash, the pending screen that took it over, or the page, and never the
  // bars or two loaders
  expect(frames.filter((frame) => !frame.splash && frame.loaders === 0 && !frame.page)).toEqual([]);
  expect(frames.filter((frame) => frame.bars || frame.loaders > 1)).toEqual([]);
});

test("the splash is in the system's dark scheme from the first paint, on the page's body", async ({ newContext }) => {
  const context = await newContext({ colorScheme: 'dark' });
  const page = await context.newPage();
  // The page as it first paints: index.html alone, before its scripts run
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto(PAGE);
  const splash = page.locator('#mq-brand-splash');
  await expect(splash).toBeVisible();
  const backgrounds = await splash.evaluate((element) => [getComputedStyle(element).backgroundColor, getComputedStyle(document.body).backgroundColor]);
  expect(backgrounds).toEqual(['rgb(26, 35, 40)', 'rgb(26, 35, 40)']);
  await expect(page.getByRole('img', { name: 'Loading dagboard.ai' })).toBeVisible();
});

test("the splash draws the app's symbol over its DAG where the page is too narrow for the wordmark, and the wordmark otherwise", async ({ newContext }) => {
  for (const [width, shown] of [
    [1280, 'mq-brand-wide'],
    [240, 'mq-brand-compact'],
  ] as const) {
    const context = await newContext({ viewport: { width, height: 640 } });
    const page = await context.newPage();
    // The page as it first paints: index.html alone, before its scripts run
    await page.route('**/assets/*.js', (route) => route.abort());
    await page.goto(PAGE);
    const loader = page.getByRole('img', { name: 'Loading dagboard.ai' });
    await expect(loader).toBeVisible();
    await expect(loader).toHaveClass(`mq-brand-loader ${shown}`);
    if (shown === 'mq-brand-compact') {
      // The d in the ink, and the symbol's node in the colour of a node that runs, amber, in the page's
      // scheme: the system's, before the app sets its own, which this file's setting makes dark in Firefox
      const strokes = await loader.locator('path:not(.mq-brand-edge):not(.mq-brand-pulse)').evaluateAll((paths) => paths.map((path) => getComputedStyle(path).stroke));
      const dark = await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches);
      expect(strokes).toEqual(dark ? ['rgb(232, 237, 241)', 'rgb(229, 160, 74)'] : ['rgb(29, 43, 54)', 'rgb(217, 130, 43)']);
      // No larger than the wordmark draws the DAG in the widest box
      expect((await loader.boundingBox())!.width).toBeLessThanOrEqual(92);
    }
  }
});
