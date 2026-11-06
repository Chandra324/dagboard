// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://dagboard.ai/docs/?utm_source=newsletter&email=someone%40example.test#start", "referrer": "https://news.example.test/private/path?q=dagboard"}
// The site's analytics script, with Plausible's endpoint stubbed: once the build names
// a Plausible site, it counts the page's view with its URL keeping only the source parameters and
// no hash, and the referrer's origin only, and it sets no cookie and keeps nothing in storage.
import { beforeAll, describe, expect, it, vi } from 'vitest';

const ENDPOINT = 'https://plausible.io/api/event';

/** What went to Plausible. */
const events: Record<string, unknown>[] = [];

let analytics: typeof import('../src/analytics.ts');

beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) !== ENDPOINT) throw new Error(`fetch of ${String(input)}`);
    events.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(null, { status: 202 });
  });
  // The tracker watches the page's height for its scroll depth, which jsdom doesn't lay out
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  // What vite.config.ts defines for SITE_PLAUSIBLE_DOMAIN
  vi.stubGlobal('__SITE_PLAUSIBLE_DOMAIN__', 'dagboard.ai');
  analytics = await import('../src/analytics.ts');
});

describe("the site's analytics", () => {
  it("count the page's view for the build's site, with no hash, no query but its source, and the referrer's origin", async () => {
    await vi.waitFor(() => expect(events.filter(({ n }) => n === 'pageview')).toHaveLength(1));
    expect(events[0]).toMatchObject({
      n: 'pageview',
      d: 'dagboard.ai',
      u: 'https://dagboard.ai/docs/?utm_source=newsletter',
      r: 'https://news.example.test',
    });
    expect(JSON.stringify(events)).not.toMatch(/someone|private|#start|q=dagboard/);
  });

  it('set no cookie and keep nothing in storage', () => {
    expect(document.cookie).toBe('');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("keep only the source parameters in a page's URL", () => {
    expect(analytics.pageUrl('https://dagboard.ai/')).toBe('https://dagboard.ai/');
    expect(analytics.pageUrl('https://dagboard.ai/privacy/?ref=hn&x=1&utm_campaign=launch#top')).toBe('https://dagboard.ai/privacy/?ref=hn&utm_campaign=launch');
    expect(analytics.pageUrl('https://dagboard.ai/docs/bricks/?token=abc')).toBe('https://dagboard.ai/docs/bricks/');
  });

  it("keep a referrer's origin only, and none for the site's own pages", () => {
    const site = 'https://dagboard.ai';
    expect(analytics.referrerOrigin('https://search.example.test/?q=secret', site)).toBe('https://search.example.test');
    expect(analytics.referrerOrigin('https://dagboard.ai/docs/', site)).toBeNull();
    expect(analytics.referrerOrigin('', site)).toBeNull();
    expect(analytics.referrerOrigin(null, site)).toBeNull();
    expect(analytics.referrerOrigin('not a URL', site)).toBeNull();
  });

  it('scrub every event the same way', () => {
    expect(analytics.scrub({ n: 'engagement', u: 'https://dagboard.ai/terms/?a=b#c', d: 'dagboard.ai', r: 'https://dagboard.ai/' }, 'https://dagboard.ai'))
      .toEqual({ n: 'engagement', u: 'https://dagboard.ai/terms/', d: 'dagboard.ai', r: null });
  });
});
