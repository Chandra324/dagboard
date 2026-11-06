// Calls to the account service, at api.dagboard.ai behind API Gateway, with the
// subscriber's Firebase ID token on each: the gateway and the service both check it. Subscribers'
// services, such as billing, call it through accountFetch() too.
import type { AccountConfig } from './config.ts';
import type { Session } from './types.ts';

/** An answer from the account service that isn't a success, with its status. */
export class AccountServiceError extends Error {
  readonly status: number;
  /** The reason's code, where the service gives one, such as RECENT_SIGN_IN. */
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    if (code !== undefined) {
      this.code = code;
    }
  }
}

/** A request to the account service at `path`, with `session`'s ID token. */
export async function accountFetch(config: AccountConfig, session: Session, path: string, init: RequestInit = {}, get: typeof fetch = fetch): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${await session.idToken()}`);
  return get(new URL(path, config.service), { ...init, headers, credentials: 'omit' });
}

/** The subscriber the service sees, `user:<verified email>`, as its GET /v1/me answers. */
export async function whoAmI(config: AccountConfig, session: Session, get: typeof fetch = fetch): Promise<string> {
  const answer = await accountFetch(config, session, '/v1/me', {}, get);
  const body = (await answer.json().catch(() => ({}))) as { subject?: unknown; error?: unknown };
  if (!answer.ok || typeof body.subject !== 'string') {
    throw new AccountServiceError(answer.status, typeof body.error === 'string' ? body.error : `The account service answered ${answer.status}`);
  }
  return body.subject;
}
