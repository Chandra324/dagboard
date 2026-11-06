// The subscriber's storage on the account service, which Settings → Account shows: what
// their files use, against what their plan allows, and the archive, one zip of everything the
// service keeps for them, their workspace's files under workspace/.
import { ACCOUNT_ARCHIVE, STORAGE_ROUTES, type StorageUsage } from '@microquant/contracts/account-storage';
import type { AccountConfig } from './config.ts';
import { answerOf, localDay } from './data.ts';
import { accountFetch } from './service.ts';
import type { Session } from './types.ts';

/** What the subscriber's files use, against their plan, or null where the service keeps no files. */
export async function storageUsage(config: AccountConfig, session: Session, get: typeof fetch = fetch): Promise<StorageUsage | null> {
  const response = await accountFetch(config, session, STORAGE_ROUTES.usage, {}, get);
  // The service's storage routes are off without a bucket
  if (response.status === 404) {
    return null;
  }
  return answerOf<StorageUsage>(response);
}

/** The archive of the account, as a zip. */
export async function accountArchive(config: AccountConfig, session: Session, get: typeof fetch = fetch): Promise<Blob> {
  const response = await accountFetch(config, session, ACCOUNT_ARCHIVE, {}, get);
  if (!response.ok) {
    await answerOf(response);
  }
  return response.blob();
}

/** The archive's name, for the local day, as the export's is: dagboard-account-2026-10-24.zip. */
export function archiveFileName(now: Date = new Date()): string {
  return `dagboard-account-${localDay(now)}.zip`;
}

/**
 * The plan's limit that the files reach, where they reach one: its bytes, so the service refuses
 * the writes, or its dagboards, so it refuses a new dagboard's file only.
 */
export function storageLimit({ usedBytes, allowedBytes, dagboards, maxDagboards }: StorageUsage): 'bytes' | 'dagboards' | undefined {
  if (allowedBytes !== null && usedBytes >= allowedBytes) {
    return 'bytes';
  }
  return maxDagboards !== null && dagboards >= maxDagboards ? 'dagboards' : undefined;
}
