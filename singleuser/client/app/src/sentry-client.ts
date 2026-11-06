// Sentry's client for the error reports (error-reports.ts), in a chunk of its own, which the page
// loads after its own scripts. The client is built by hand, with three integrations, rather
// than by init(), so the chunk holds no breadcrumbs, sessions, tracing, replay or feedback.
import {
  BrowserClient, dedupeIntegration, defaultStackParser, getCurrentScope, globalHandlersIntegration, linkedErrorsIntegration,
  makeFetchTransport, type BrowserOptions,
} from '@sentry/browser';

interface SentryClientOptions {
  dsn: string;
  release: string;
  /** Default: Sentry's fetch transport. */
  transport?: BrowserOptions['transport'];
  /** What a report keeps of an event, or null to send none. */
  beforeSend: NonNullable<BrowserOptions['beforeSend']>;
}

/** Starts Sentry's client, on the current scope, with the page's global handlers. */
export function startSentryClient({ dsn, release, transport = makeFetchTransport, beforeSend }: SentryClientOptions): BrowserClient {
  const client = new BrowserClient({
    dsn,
    release,
    transport,
    stackParser: defaultStackParser,
    integrations: [globalHandlersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    // No report of the reports the SDK drops, and nothing about the user
    sendClientReports: false,
    sendDefaultPii: false,
    beforeSend,
  });
  getCurrentScope().setClient(client);
  client.init();
  return client;
}

/** Stops `client`, and takes it off the scope. */
export async function stopSentryClient(client: BrowserClient): Promise<void> {
  getCurrentScope().setClient(undefined);
  await client.close();
}
