// The assistant's errors that tell the app what to do, each with a google.rpc.ErrorInfo: the
// thread errors of ai-assistant (mq.ai_chat), so studio's resend and "thread too long" work
// unchanged, and the single-user key errors (@microquant/contracts/assistant).

import { AI_KEY_ERROR_DOMAIN, AI_KEY_MISSING } from '@microquant/contracts/assistant';
import { Code, RpcError } from '@microquant/contracts/rpc';

/** ai-assistant's ErrorInfo domain. */
export const AI_CHAT_DOMAIN = 'mq.ai_chat';
/** The thread isn't one the monoserver has: it never was, it was dropped, or the monoserver restarted. The app resends the history. */
export const THREAD_NOT_FOUND = 'THREAD_NOT_FOUND';
/** The thread, or the history resent to rebuild it, is past a size limit. */
export const THREAD_TOO_LONG = 'THREAD_TOO_LONG';

/** A google.rpc.ErrorInfo in protojson, as a status's details hold it. */
export const errorInfo = (reason: string, domain: string) => ({
  '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain, metadata: {},
});

export const threadNotFound = (): RpcError =>
  new RpcError(Code.NOT_FOUND, 'The supplied threadId was invalid', [errorInfo(THREAD_NOT_FOUND, AI_CHAT_DOMAIN)]);

export const threadTooLong = (): RpcError =>
  new RpcError(Code.RESOURCE_EXHAUSTED, 'The thread is too long', [errorInfo(THREAD_TOO_LONG, AI_CHAT_DOMAIN)]);

export const keyMissing = (): RpcError =>
  new RpcError(Code.FAILED_PRECONDITION, 'The assistant needs your AI key. Add it in the assistant\'s settings.', [
    errorInfo(AI_KEY_MISSING, AI_KEY_ERROR_DOMAIN),
  ]);
