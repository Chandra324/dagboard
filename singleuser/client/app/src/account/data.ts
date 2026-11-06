// A subscriber's data rights, on the account service: the export of what its
// services keep for them, as a JSON file, and their account's deletion, which ends their
// subscription and deletes their records there. Settings → Account calls them (AccountData.tsx).
import type { AccountConfig } from './config.ts';
import { accountFetch, AccountServiceError } from './service.ts';
import type { Session } from './types.ts';

/** What deleting the account did, as the service answers it. */
export interface Deleted {
  /** What the subscription's end did in Stripe, or null where the service has no billing. */
  stripe: { subscriptions: string[]; expired_sessions: number; kept_customers: number } | null;
  /** The records deleted, among subscriber, credits, legal_acceptances, ai_requests, ai_suspensions and interest. */
  deleted: string[];
  /** The records kept by the service's settings. */
  kept: string[];
}

/** The service's answer, or its refusal as an AccountServiceError with its reason and code. */
export async function answerOf<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => undefined)) as { error?: unknown; code?: unknown } | undefined;
  if (!response.ok || typeof body !== 'object' || body === null) {
    const reason = typeof body?.error === 'string' ? body.error : `The account service answered ${response.status}`;
    throw new AccountServiceError(response.status, reason, typeof body?.code === 'string' ? body.code : undefined);
  }
  return body as T;
}

/** Everything the services keep for the subscriber, as the export file holds it. */
export async function exportAccount(config: AccountConfig, session: Session, get: typeof fetch = fetch): Promise<unknown> {
  return answerOf<unknown>(await accountFetch(config, session, '/v1/account/export', {}, get));
}

/** Deletes the subscriber's account, confirmed with its email. */
export async function deleteAccount(config: AccountConfig, session: Session, confirm: string, get: typeof fetch = fetch): Promise<Deleted> {
  const init = { method: 'DELETE', body: JSON.stringify({ confirm }), headers: { 'Content-Type': 'application/json' } };
  return answerOf<Deleted>(await accountFetch(config, session, '/v1/account', init, get));
}

/** The day of `now` where the user is, as yyyy-mm-dd: the day a file they save is named by. */
export function localDay(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The export file's name, for the local day, as the workspace's export is: dagboard-account-2026-10-24.json. */
export function exportFileName(now: Date = new Date()): string {
  return `dagboard-account-${localDay(now)}.json`;
}

// How long a saved file's URL outlives the click, as for the workspace's export: Firefox may still
// be reading it after the click returns.
const REVOKE_AFTER = 40_000;

/** Saves `data` as a JSON file named `name`, or a Blob as it is, through a link the page clicks. Tests watch it. */
export const files = {
  save(name: string, data: unknown) {
    files.saveBlob(name, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  },
  saveBlob(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    link.style.display = 'none';
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER);
    }
  },
};
