import { describe, expect, it } from 'vitest';
import {
  INTEREST_TIERS, MAX_COMPANY, MAX_USE_CASE, readInterestRequest, readInterestRequests, readInviteRequest, type InterestRequest,
} from '../src/account-interest.ts';
import { PLANS } from '../src/plans.ts';

const REQUEST = { tier: 'pro', company: ' Acme Analytics ', size: '11-50', hosting: 'gcp', useCase: ' Risk dashboards for the desk ', contact: true };

const KEPT: InterestRequest = {
  tier: 'enterprise',
  company: 'Acme',
  size: '251+',
  hosting: 'on_premise',
  email: 'ada@example.com',
  state: 'new',
  requested: '2026-10-26T07:00:00.000Z',
  updated: '2026-10-26T07:00:00.000Z',
};

describe('requests for an invite', () => {
  it("asks for the multi-user edition's paid tiers, by their plan ids", () => {
    const ids = PLANS.plans.map(({ id }) => id);
    expect(INTEREST_TIERS.every((tier) => ids.includes(tier))).toBe(true);
    expect(INTEREST_TIERS).not.toContain(PLANS.fallback);
  });

  it('reads a request, trimmed', () => {
    expect(readInviteRequest(REQUEST)).toEqual({ tier: 'pro', company: 'Acme Analytics', size: '11-50', hosting: 'gcp', useCase: 'Risk dashboards for the desk', contact: true });
  });

  it("takes a request without what they'd build, and drops an empty one", () => {
    expect(readInviteRequest({ ...REQUEST, useCase: undefined })).not.toHaveProperty('useCase');
    expect(readInviteRequest({ ...REQUEST, useCase: '  ' })).not.toHaveProperty('useCase');
    expect(readInviteRequest({ ...REQUEST, useCase: null })).not.toHaveProperty('useCase');
  });

  it.each([
    ['not an object', []],
    ['the free tier', { ...REQUEST, tier: 'free' }],
    ['no company', { ...REQUEST, company: ' ' }],
    ['a company too long', { ...REQUEST, company: 'a'.repeat(MAX_COMPANY + 1) }],
    ['a size that is not a bucket', { ...REQUEST, size: '12' }],
    ['a hosting that is not one', { ...REQUEST, hosting: 'azure' }],
    ['a use case too long', { ...REQUEST, useCase: 'a'.repeat(MAX_USE_CASE + 1) }],
    ['a use case that is not text', { ...REQUEST, useCase: 3 }],
    ['no consent', { ...REQUEST, contact: false }],
    ['a consent that is not true', { ...REQUEST, contact: 'yes' }],
  ])('refuses %s, saying why', (_, value) => {
    const read = readInviteRequest(value);
    expect(read).toHaveProperty('problem');
    expect((read as { problem: string }).problem).not.toBe('');
  });

  it('reads the requests the service answers, and nothing else', () => {
    expect(readInterestRequests({ requests: [KEPT] })).toEqual({ requests: [KEPT] });
    expect(readInterestRequest({ ...KEPT, useCase: 'Dashboards', note: 'staff only' })).toEqual({ ...KEPT, useCase: 'Dashboards' });
    expect(readInterestRequests({ requests: [{ ...KEPT, state: 'maybe' }] })).toBeUndefined();
    expect(readInterestRequests({ requests: [{ ...KEPT, email: undefined }] })).toBeUndefined();
    expect(readInterestRequests({})).toBeUndefined();
    expect(readInterestRequests(null)).toBeUndefined();
  });
});
