// The build's settings for the app's outbound calls: the Sentry DSN and the Plausible site, from
// the build's environment, which the app's network policy limits to Sentry's ingest
// hosts and plausible.io, and the hosts they add to the page's CSP.
import { describe, expect, it } from 'vitest';
import { appConfig } from '../vite.config.ts';
import { PLAUSIBLE_ORIGIN, reportOrigins, reportSettings, sentryIngest } from '../vite/reports.ts';

const DSN = 'https://0123456789abcdef@o42.ingest.us.sentry.io/4507';

describe('reportSettings', () => {
  it('reads SENTRY_DSN and PLAUSIBLE_DOMAIN, and leaves out what is unset or empty', () => {
    expect(reportSettings({})).toEqual({});
    expect(reportSettings({ SENTRY_DSN: ' ', PLAUSIBLE_DOMAIN: '' })).toEqual({});
    expect(reportSettings({ SENTRY_DSN: DSN, PLAUSIBLE_DOMAIN: 'Dagboard.AI' })).toEqual({ sentryDsn: DSN, plausibleDomain: 'dagboard.ai' });
  });

  it("refuses a DSN that isn't for one of Sentry's ingest hosts, and a domain that isn't one", () => {
    for (const dsn of [
      'not a url',
      'http://key@o42.ingest.sentry.io/1',
      'https://o42.ingest.sentry.io/1',
      'https://key@o42.ingest.sentry.io/',
      'https://key@sentry.example.com/1',
      'https://key@o42.ingest.sentry.io.example.com/1',
      'https://key@o42.ingest.sentry.io:8443/1',
    ]) {
      expect(() => reportSettings({ SENTRY_DSN: dsn }), dsn).toThrow(/SENTRY_DSN/);
    }
    for (const domain of ['https://dagboard.ai', 'dagboard.ai/', 'localhost', 'a b.ai']) {
      expect(() => reportSettings({ PLAUSIBLE_DOMAIN: domain }), domain).toThrow(/PLAUSIBLE_DOMAIN/);
    }
  });
});

describe('the hosts', () => {
  it("are the DSN's ingest host, a region's too, and Plausible's", () => {
    expect(sentryIngest(DSN)).toBe('https://o42.ingest.us.sentry.io');
    expect(sentryIngest('https://key@o42.ingest.sentry.io/7')).toBe('https://o42.ingest.sentry.io');
    expect(reportOrigins()).toEqual([]);
    expect(reportOrigins({ sentryDsn: DSN })).toEqual(['https://o42.ingest.us.sentry.io']);
    expect(reportOrigins({ plausibleDomain: 'dagboard.ai' })).toEqual([PLAUSIBLE_ORIGIN]);
    expect(PLAUSIBLE_ORIGIN).toBe('https://plausible.io');
  });
});

describe("the app's config", () => {
  const names = (config: ReturnType<typeof appConfig>) => (config.plugins ?? []).flat().map((plugin) => (plugin as { name: string }).name);

  it('tells the app the settings, and writes source maps only for error reports', () => {
    const none = appConfig({ reports: {} });
    expect(none.define).toMatchObject({ __SENTRY_DSN__: 'null', __PLAUSIBLE_DOMAIN__: 'null' });
    expect(names(none)).not.toContain('microquant:source-maps');

    const both = appConfig({ reports: { sentryDsn: DSN, plausibleDomain: 'dagboard.ai' } });
    expect(both.define).toMatchObject({ __SENTRY_DSN__: JSON.stringify(DSN), __PLAUSIBLE_DOMAIN__: '"dagboard.ai"' });
    expect(names(both)).toContain('microquant:source-maps');
  });
});
