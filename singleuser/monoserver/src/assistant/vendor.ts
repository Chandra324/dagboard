// What the engines for the vendors' own APIs share: one POST of JSON to the vendor's one
// URL, with the user's key in its headers and without the page's credentials, tried three times on
// a failed connection, a timeout, a conflict, the rate limit or a server error, and the monoserver's
// own errors for the vendor's HTTP status, never the vendor's body, which may quote the request.

import { AI_KEY_ERROR_DOMAIN, AI_KEY_REFUSED } from '@microquant/contracts/assistant';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { AI_CHAT_DOMAIN, errorInfo, THREAD_TOO_LONG } from './errors.ts';

// As ai-assistant retries OpenAI: three attempts, on a timeout, a conflict, the rate limit, a
// server error or a failed connection
const BACKOFFS_MS = [500, 1500];

/** The vendor's credit or quota is used up: not retried, unlike the rate limit. */
export const NO_CREDIT = 402;

interface VendorPost {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  /** The model the call names, which the errors name. */
  model: string;
  fetch: typeof fetch;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  signal: AbortSignal;
  /**
   * The status to answer for an error response, from its status and its body, for a vendor whose
   * status alone doesn't say a refused key (401) or a used-up credit (NO_CREDIT). The body is read
   * only to classify it, never repeated. Default: the status.
   */
  classify?: (status: number, body: unknown) => number;
}

/** The vendor's answer, parsed, or the monoserver's error for its failure. Rejects with the signal's reason when it aborts. */
export async function postToVendor({ url, headers, body, model, fetch, sleep, signal, classify }: VendorPost): Promise<unknown> {
  const text = JSON.stringify(body);
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: text, signal, credentials: 'omit' });
    } catch {
      if (signal.aborted) {
        throw signal.reason;
      }
      if (attempt < BACKOFFS_MS.length) {
        await sleep(BACKOFFS_MS[attempt], signal);
        continue;
      }
      throw new RpcError(Code.UNAVAILABLE, "Couldn't reach the AI vendor. Check the connection, and try again.");
    }
    if (response.ok) {
      try {
        return await response.json();
      } catch {
        if (signal.aborted) {
          throw signal.reason;
        }
        throw new RpcError(Code.INTERNAL, "The AI vendor's answer couldn't be read");
      }
    }
    let status = response.status;
    if (classify === undefined) {
      // The body may quote the request, so only the status is read
      await response.body?.cancel().catch(() => undefined);
    } else {
      status = classify(status, await response.json().catch(() => undefined));
    }
    if (retriable(status) && attempt < BACKOFFS_MS.length) {
      await sleep(BACKOFFS_MS[attempt], signal);
      continue;
    }
    throw vendorError(status, model);
  }
}

const retriable = (status: number): boolean => status === 408 || status === 409 || status === 429 || status >= 500;

/** The monoserver's error for the vendor's HTTP status. */
export function vendorError(status: number, model: string): RpcError {
  switch (status) {
    case 401:
      return new RpcError(Code.UNAUTHENTICATED, 'The AI vendor refused the key. Check it, or set another.', [errorInfo(AI_KEY_REFUSED, AI_KEY_ERROR_DOMAIN)]);
    case NO_CREDIT:
      return new RpcError(Code.FAILED_PRECONDITION, "The AI vendor refused the request: your account with the vendor is out of credit or quota. Check its billing.");
    case 403:
      return new RpcError(Code.PERMISSION_DENIED, `The AI vendor refused the key for this request: it may not be allowed to use ${model}.`, [
        errorInfo(AI_KEY_REFUSED, AI_KEY_ERROR_DOMAIN),
      ]);
    case 404:
      return new RpcError(Code.FAILED_PRECONDITION, `The AI vendor doesn't know the model ${model}. Choose another in the assistant's settings.`);
    case 400:
      return new RpcError(Code.FAILED_PRECONDITION, "The AI vendor refused the request (HTTP 400). Check the model, and your account's credit with the vendor.");
    case 413:
      // THREAD_TOO_LONG, so the app's next question starts a new conversation
      return new RpcError(Code.RESOURCE_EXHAUSTED, 'The conversation is too large for the AI vendor. Start a new one.', [
        errorInfo(THREAD_TOO_LONG, AI_CHAT_DOMAIN),
      ]);
    case 429:
      return new RpcError(Code.RESOURCE_EXHAUSTED, "The AI vendor's rate limit was reached. Try again in a moment.");
  }
  if (retriable(status)) {
    return new RpcError(Code.UNAVAILABLE, `The AI vendor is unavailable or overloaded (HTTP ${status}). Try again in a moment.`);
  }
  return new RpcError(Code.UNKNOWN, `The AI vendor answered HTTP ${status}`);
}

/** The model declined to answer, or the vendor's moderation stopped the prompt or the answer. */
export const declined = (): RpcError =>
  new RpcError(Code.FAILED_PRECONDITION, 'The model declined to answer. Rephrase the request, or choose another model.');

export function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    const abort = (): void => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
  });
}

/** Whether `value` is a plain object. */
export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
