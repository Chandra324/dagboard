// A subscriber's managed AI credits through a fake `send`, in the panel's credits.
import { FAKE_CREDITS } from '@microquant/contracts/managed-ai-testing';
import { describe, expect, it } from 'vitest';
import { Code, statusOfRejection } from '../src/errors.ts';
import { assistantCredits, managedCredits } from '../src/managed-ai.ts';

const failure = (call: Promise<unknown>) => call.then(() => expect.unreachable('the call should have failed'), (e: unknown) => statusOfRejection(e));

describe('managedCredits', () => {
  it("reads GET /v1/ai/credits in credits rather than the ledger's millionths", async () => {
    const asked: string[] = [];
    const credits = await managedCredits(async (path) => {
      asked.push(path);
      return Response.json({ credits: { ...FAKE_CREDITS, usedMicrocredits: 900_500_000, topUpMicrocredits: 20_000_000, balanceMicrocredits: 119_500_000 } });
    });
    expect(asked).toEqual(['/v1/ai/credits']);
    expect(credits).toEqual({
      plan: 'pro', unlimited: false, allowance: 1000, used: 900.5, balance: 119.5, banked: 20, available: true, periodEnd: FAKE_CREDITS.periodEnd,
    });
  });

  it("rejects with UNAVAILABLE, in the service's words where it gave some, or for credits it can't read", async () => {
    await expect(failure(managedCredits(async () => Response.json({ error: 'Sign in first' }, { status: 401 })))).resolves.toMatchObject({
      code: Code.UNAVAILABLE, message: 'Sign in first',
    });
    await expect(failure(managedCredits(async () => new Response('Bad gateway', { status: 502 })))).resolves.toMatchObject({
      message: 'The account service answered 502',
    });
    await expect(failure(managedCredits(async () => Response.json({ credits: { plan: 'pro' } })))).resolves.toMatchObject({
      message: "The account service's credits couldn't be read",
    });
  });

  it("lists each pack's credits left and its expiry, soonest-expiring first, as the service does", () => {
    const grants = [
      { microcredits: 120_500_000, purchased: '2026-01-10T09:00:00Z', expires: '2027-01-10T09:00:00Z' },
      { microcredits: 500_000_000, purchased: '2026-10-01T09:00:00Z', expires: '2027-10-01T09:00:00Z' },
    ];
    expect(assistantCredits({ ...FAKE_CREDITS, topUpMicrocredits: 620_500_000, grants }).packs).toEqual([
      { credits: 120.5, purchased: '2026-01-10T09:00:00Z', expires: '2027-01-10T09:00:00Z' },
      { credits: 500, purchased: '2026-10-01T09:00:00Z', expires: '2027-10-01T09:00:00Z' },
    ]);
    expect(assistantCredits(FAKE_CREDITS)).not.toHaveProperty('packs');
  });

  it('banks no credits below 0, when a call overshot the balance', () => {
    expect(assistantCredits({ ...FAKE_CREDITS, topUpMicrocredits: -3_000_000 }).banked).toBe(0);
  });

  it('leaves out a period end the ledger has none of', () => {
    const withoutEnd = { ...FAKE_CREDITS };
    delete withoutEnd.periodEnd;
    expect(assistantCredits(withoutEnd)).not.toHaveProperty('periodEnd');
  });
});
