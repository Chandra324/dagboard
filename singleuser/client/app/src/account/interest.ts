// Requests for an invite to Pro and Enterprise, which start by invitation only:
// the signed-in user's own requests, and a new or changed one, on the account service's
// /v1/interest, with their Firebase ID token. The service checks a request as the
// contract does, and answers why it refuses one.
import { INTEREST_ROUTES, readInterestRequest, readInterestRequests, type InterestRequest, type InviteRequest } from '@microquant/contracts/account-interest';
import type { AccountConfig } from './config.ts';
import { answerOf } from './data.ts';
import { accountFetch, AccountServiceError } from './service.ts';
import type { Session } from './types.ts';

/** The user's requests, oldest first. */
export async function interestRequests(config: AccountConfig, session: Session, get: typeof fetch = fetch): Promise<InterestRequest[]> {
  const read = readInterestRequests(await answerOf<unknown>(await accountFetch(config, session, INTEREST_ROUTES.requests, {}, get)));
  if (read === undefined) throw new AccountServiceError(502, "The account service's answer isn't a list of requests");
  return read.requests;
}

/** Sends the user's request for an invite, and answers it as the service keeps it. */
export async function requestInvite(config: AccountConfig, session: Session, request: InviteRequest, get: typeof fetch = fetch): Promise<InterestRequest> {
  const init = { method: 'POST', body: JSON.stringify(request), headers: { 'Content-Type': 'application/json' } };
  const read = readInterestRequest(await answerOf<unknown>(await accountFetch(config, session, INTEREST_ROUTES.requests, init, get)));
  if (read === undefined) throw new AccountServiceError(502, "The account service's answer isn't a request");
  return read;
}
