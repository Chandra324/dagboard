import { readableMessage } from '@microquant/ui-core/core/backend/errors.ts';

/**
 * What went wrong, from an error, a port call's rejection, or any other value thrown. A port call
 * rejects with the gateway's error Response, whose `error` field holds the google.rpc.Status, so
 * its message is the status's: the Response itself reads as "[object Response]". A browser's own
 * message for a request that got no answer, as offline, reads as one for people (readableMessage).
 */
export const messageOf = (error: unknown): string => {
  if (error instanceof Error) {
    return readableMessage(error.message);
  }
  if (typeof Response !== 'undefined' && error instanceof Response) {
    const message = (error as { error?: { message?: unknown } | null }).error?.message;
    return typeof message === 'string' && message !== '' ? readableMessage(message) : `HTTP ${error.status} ${error.statusText}`.trim();
  }
  return String(error);
};
