// A subscriber's managed AI credits, as the account service's GET
// /v1/ai/credits answers them (@microquant/contracts/managed-ai), in the credits the assistant's
// panel shows, 100 to the pound, rather than the ledger's millionths, with the banked credits, from
// one-off packs, apart from the period's. The single-user app reads them for the signed-in
// subscriber; the caller gives `send`, which adds its own sign-in, as billing's calls do
// (billing.ts).
import { MANAGED_CREDITS_PATH, readManagedCredits, readManagedRefusal, type ManagedCredits } from '@microquant/contracts/managed-ai';

import { Code, errorResponse } from './errors.ts';
import type { AssistantCredits } from './ports.ts';

/** Sends a GET to the account service's `path`, with the caller's sign-in. */
type ManagedSend = (path: string) => Promise<Response>;

const MICROCREDITS = 1_000_000;

/** The ledger's millionths as the panel's credits. */
export function assistantCredits(credits: ManagedCredits): AssistantCredits {
  return {
    plan: credits.plan,
    unlimited: credits.unlimited,
    allowance: credits.allowanceMicrocredits / MICROCREDITS,
    used: credits.usedMicrocredits / MICROCREDITS,
    balance: credits.balanceMicrocredits / MICROCREDITS,
    // Below 0 when a call overshot the balance, which the period's allowance then makes up
    banked: Math.max(credits.topUpMicrocredits, 0) / MICROCREDITS,
    ...(credits.grants !== undefined && {
      packs: credits.grants.map(({ microcredits, purchased, expires }) => ({ credits: Math.max(microcredits, 0) / MICROCREDITS, purchased, expires })),
    }),
    available: credits.available,
    ...(credits.periodEnd !== undefined && { periodEnd: credits.periodEnd }),
  };
}

/**
 * The subscriber's credits, through `send`. A refusal, or an answer that isn't credits, rejects
 * with UNAVAILABLE, as the gateway's error Response, with the service's words where it gave some.
 */
export async function managedCredits(send: ManagedSend): Promise<AssistantCredits> {
  const answer = await send(MANAGED_CREDITS_PATH);
  const body: unknown = await answer.json().catch(() => undefined);
  const failed = (message: string) => errorResponse({ code: Code.UNAVAILABLE, message, details: [] });
  if (!answer.ok) {
    throw failed(readManagedRefusal(body).error ?? `The account service answered ${answer.status}`);
  }
  try {
    return assistantCredits(readManagedCredits((body as { credits?: unknown } | undefined)?.credits));
  } catch {
    throw failed("The account service's credits couldn't be read");
  }
}
