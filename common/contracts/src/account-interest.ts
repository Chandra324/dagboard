// Requests for an invite to the multi-user edition's Pro and Enterprise tiers,
// which start by invitation only: a signed-in subscriber of the account service at api.dagboard.ai,
// with a verified email, asks for an invite on the single-user app's Pro & Enterprise page, and
// microQuant's staff list the requests and mark them invited or declined through the service's
// staff routes, which the admin console calls. Both ends of the subscriber's routes read these
// contracts: the account service, and the page in the app.

/** The subscriber's routes, with their Firebase ID token. */
export const INTEREST_ROUTES = {
  /** GET → InterestRequests: the subscriber's own requests. POST InviteRequest → InterestRequest: the request kept. */
  requests: '/v1/interest',
} as const;

/** The tiers an invite is asked for, by their plan ids in plans/plans.json. */
export const INTEREST_TIERS = ['pro', 'enterprise'] as const;
export type InterestTier = (typeof INTEREST_TIERS)[number];

/** How many people would use it, as buckets. */
export const TEAM_SIZES = ['1-10', '11-50', '51-250', '251+'] as const;
export type TeamSize = (typeof TEAM_SIZES)[number];

/** Where they'd run it: hosted for them, on premise, either, or bought through a cloud's marketplace. */
export const HOSTING = ['hosted', 'on_premise', 'either', 'gcp', 'aws'] as const;
export type Hosting = (typeof HOSTING)[number];

/** Where a request is: new, or marked by staff once they invited the requester or declined. */
export const INTEREST_STATES = ['new', 'invited', 'declined'] as const;
export type InterestState = (typeof INTEREST_STATES)[number];

/** The most characters of the company's name, and of what they'd build. */
export const MAX_COMPANY = 200;
export const MAX_USE_CASE = 1000;

/** A request for an invite, as the page posts it. */
export interface InviteRequest {
  tier: InterestTier;
  /** The company or team, at most MAX_COMPANY characters. */
  company: string;
  size: TeamSize;
  hosting: Hosting;
  /** What they'd build, at most MAX_USE_CASE characters, or none. */
  useCase?: string;
  /** Their consent to be contacted about the invite, which a request needs. */
  contact: true;
}

/** A request as the service keeps it, as the subscriber reads it back: without staff's notes or who acted. */
export interface InterestRequest extends Omit<InviteRequest, 'contact'> {
  /** The verified email the invite goes to, in lower case. */
  email: string;
  state: InterestState;
  /** When it was first asked for, and last changed by the subscriber, as RFC 3339 text. */
  requested: string;
  updated: string;
}

/** GET /v1/interest's answer. */
export interface InterestRequests {
  requests: InterestRequest[];
}

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T => (values as readonly unknown[]).includes(value);

/** Text of at most `max` characters, trimmed, or undefined when it isn't text. */
const textOf = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length <= max ? text : undefined;
};

/** `value` as an InviteRequest, trimmed, or why it isn't one, as a message for the requester. */
export function readInviteRequest(value: unknown): InviteRequest | { problem: string } {
  const it = (typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined) as Record<string, unknown> | undefined;
  if (it === undefined) return { problem: 'The request is a JSON object' };
  if (!isOneOf(INTEREST_TIERS, it.tier)) return { problem: `The tier is ${INTEREST_TIERS.join(' or ')}` };
  const company = textOf(it.company, MAX_COMPANY);
  if (company === undefined || company === '') return { problem: `Name the company or team, in at most ${MAX_COMPANY} characters` };
  if (!isOneOf(TEAM_SIZES, it.size)) return { problem: `The team's size is one of ${TEAM_SIZES.join(', ')}` };
  if (!isOneOf(HOSTING, it.hosting)) return { problem: `Where it runs is one of ${HOSTING.join(', ')}` };
  const useCase = it.useCase === undefined || it.useCase === null ? '' : textOf(it.useCase, MAX_USE_CASE);
  if (useCase === undefined) return { problem: `What you'd build is at most ${MAX_USE_CASE} characters` };
  if (it.contact !== true) return { problem: 'Agree to be contacted about your invite' };
  return { tier: it.tier, company, size: it.size, hosting: it.hosting, ...(useCase !== '' && { useCase }), contact: true };
}

/** `value` as an InterestRequest, or undefined when it isn't one. */
export function readInterestRequest(value: unknown): InterestRequest | undefined {
  const it = value as Partial<InterestRequest> | null;
  if (typeof it !== 'object' || it === null) return undefined;
  if (!isOneOf(INTEREST_TIERS, it.tier) || !isOneOf(TEAM_SIZES, it.size) || !isOneOf(HOSTING, it.hosting) || !isOneOf(INTEREST_STATES, it.state)) return undefined;
  if (typeof it.company !== 'string' || typeof it.email !== 'string' || typeof it.requested !== 'string' || typeof it.updated !== 'string') return undefined;
  if (it.useCase !== undefined && typeof it.useCase !== 'string') return undefined;
  const { tier, company, size, hosting, useCase, email, state, requested, updated } = it;
  return { tier, company, size, hosting, ...(useCase !== undefined && { useCase }), email, state, requested, updated };
}

/** `value` as InterestRequests, or undefined when it isn't one. */
export function readInterestRequests(value: unknown): InterestRequests | undefined {
  const requests = (value as Partial<InterestRequests> | null)?.requests;
  if (!Array.isArray(requests)) return undefined;
  const read = requests.map(readInterestRequest);
  return read.every((one) => one !== undefined) ? { requests: read } : undefined;
}
