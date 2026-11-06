// What the build tells the app about the app's outbound calls: the Sentry DSN that
// error reports go to, and the Plausible site that the analytics count for. The build reads them
// from its environment, SENTRY_DSN and PLAUSIBLE_DOMAIN. With neither set, as in `vite dev`, the
// tests, CI and the browser tests, the app sends nothing, and the CSP's connect-src names no more
// hosts. The app's network policy allows only Sentry's ingest hosts and plausible.io,
// so the build fails on a DSN for any other host.

export interface ReportSettings {
  /** Sentry's DSN, such as `https://<key>@o<n>.ingest.us.sentry.io/<project>`. Without it, no error report is sent. */
  sentryDsn?: string;
  /** The Plausible site the app's page views count for, such as `dagboard.ai`. Without it, nothing is counted. */
  plausibleDomain?: string;
}

/** Where Plausible's tracker sends its events, `/api/event`. */
export const PLAUSIBLE_ORIGIN = 'https://plausible.io';

/** Sentry's ingest hosts: `o<n>.ingest.sentry.io`, or a region's, such as `o<n>.ingest.us.sentry.io`. */
const SENTRY_INGEST = /^[a-z0-9-]+\.ingest\.(?:[a-z]{2}\.)?sentry\.io$/;

/** A host name, such as `dagboard.ai`. */
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** The ingest origin that `dsn` names, such as `https://o1.ingest.us.sentry.io`. It throws on a DSN that isn't Sentry's. */
export function sentryIngest(dsn: string): string {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    throw new Error(`SENTRY_DSN isn't a URL: ${dsn}`);
  }
  if (url.protocol !== 'https:' || url.username === '' || !/^\/\d+$/.test(url.pathname) || !SENTRY_INGEST.test(url.hostname) || url.port !== '') {
    throw new Error(`SENTRY_DSN must be a Sentry DSN, https://<key>@<org>.ingest[.<region>].sentry.io/<project>, the only error reports host the app's network policy allows: ${dsn}`);
  }
  return url.origin;
}

/** The settings in `env`, checked: an empty value is unset. */
export function reportSettings(env: Readonly<Record<string, string | undefined>> = process.env): ReportSettings {
  const sentryDsn = env.SENTRY_DSN?.trim() || undefined;
  const plausibleDomain = env.PLAUSIBLE_DOMAIN?.trim().toLowerCase() || undefined;
  if (sentryDsn !== undefined) {
    sentryIngest(sentryDsn);
  }
  if (plausibleDomain !== undefined && !DOMAIN.test(plausibleDomain)) {
    throw new Error(`PLAUSIBLE_DOMAIN must be the site's domain, as Plausible names it, such as dagboard.ai: ${plausibleDomain}`);
  }
  return { ...(sentryDsn && { sentryDsn }), ...(plausibleDomain && { plausibleDomain }) };
}

/** The origins the page's connect-src adds for `settings`: Sentry's ingest host, and Plausible's. */
export function reportOrigins({ sentryDsn, plausibleDomain }: ReportSettings = {}): string[] {
  return [...(sentryDsn === undefined ? [] : [sentryIngest(sentryDsn)]), ...(plausibleDomain === undefined ? [] : [PLAUSIBLE_ORIGIN])];
}
