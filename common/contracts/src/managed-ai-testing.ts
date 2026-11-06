// A fake of the account service's managed AI routes, for the tests of the
// browser's side: POST /v1/ai/reply answers the replies it's given in turn, charges each one from the
// rate card, and refuses with CREDITS_EXHAUSTED once none are left, and GET /v1/ai/credits answers
// the balance. It checks the token as the service does, and keeps every request it got. The app
// never imports this module.

import {
  CREDITS_EXHAUSTED, MANAGED_CREDITS_PATH, MANAGED_REPLY_PATH, MODEL_NOT_IN_PLAN, readManagedRequest, type ManagedCredits, type ManagedMessage,
  type ManagedPart, type ManagedReply, type ManagedReplyRequest, type ManagedUsage,
} from './managed-ai.ts';
import { microcredits, RATES, type RateCard } from './rates.ts';

/** The fake's origin, by default. */
export const FAKE_ACCOUNT_SERVICE = 'https://api.account.test';
/** The token it takes, by default. */
export const FAKE_ID_TOKEN = 'fake-firebase-id-token';

/** One reply: the parts of the model's message, or a response the fake answers in its place. */
export type FakeTurn = ManagedPart[] | (() => Response);

export interface FakeManagedAiOptions {
  origin?: string;
  token?: string;
  /** The subscriber's credits to start with. Default: Pro's, with 100 credits left of 1,000. */
  credits?: Partial<ManagedCredits>;
  turns?: FakeTurn[];
  /** The tokens each reply used. Default: 10,000 in and 500 out. */
  usage?: Partial<ManagedUsage>;
  card?: RateCard;
}

export interface FakeRequest {
  method: string;
  path: string;
  authorization: string | null;
  body?: ManagedReplyRequest;
}

const CREDIT = 1_000_000;

/** Pro's credits, with 100 of 1,000 left. */
export const FAKE_CREDITS: ManagedCredits = {
  plan: 'pro', unlimited: false, allowanceMicrocredits: 1000 * CREDIT, usedMicrocredits: 900 * CREDIT, topUpMicrocredits: 0,
  balanceMicrocredits: 100 * CREDIT, available: true, periodEnd: '2026-11-23T00:00:00Z',
};

export class FakeManagedAi {
  readonly origin: string;
  readonly requests: FakeRequest[] = [];
  credits: ManagedCredits;
  private readonly token: string;
  private readonly turns: FakeTurn[];
  private readonly usage: ManagedUsage;
  private readonly card: RateCard;

  constructor({ origin = FAKE_ACCOUNT_SERVICE, token = FAKE_ID_TOKEN, credits = {}, turns = [], usage = {}, card = RATES }: FakeManagedAiOptions = {}) {
    this.origin = origin;
    this.token = token;
    this.credits = { ...FAKE_CREDITS, ...credits };
    this.turns = [...turns];
    this.usage = { input: 10_000, cacheRead: 0, cacheWrite: 0, output: 500, ...usage };
    this.card = card;
  }

  /** Adds replies to answer. */
  answer(...turns: FakeTurn[]): void {
    this.turns.push(...turns);
  }

  /** The requests to the reply route, in order. */
  get replies(): ManagedReplyRequest[] {
    return this.requests.flatMap(({ body }) => (body ? [body] : []));
  }

  readonly fetch: typeof fetch = async (input, init = {}) => {
    init.signal?.throwIfAborted();
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init.method ?? 'GET';
    const authorization = new Headers(init.headers).get('authorization');
    const request: FakeRequest = { method, path: url.pathname, authorization };
    this.requests.push(request);
    if (url.origin !== this.origin) {
      throw new TypeError(`the fake account service is at ${this.origin}, not ${url.origin}`);
    }
    if (authorization !== `Bearer ${this.token}`) {
      return Response.json({ error: 'Sign in first: this needs a Firebase ID token' }, { status: 401 });
    }
    if (method === 'GET' && url.pathname === MANAGED_CREDITS_PATH) {
      return Response.json({ credits: this.credits });
    }
    if (method !== 'POST' || url.pathname !== MANAGED_REPLY_PATH) {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }
    let body: ManagedReplyRequest;
    try {
      body = readManagedRequest(JSON.parse(String(init.body)));
    } catch (error) {
      return Response.json({ error: (error as Error).message }, { status: 400 });
    }
    request.body = body;
    const models = this.card.models.filter(({ plans }) => plans.includes(this.credits.plan));
    const model = body.model === undefined ? models[0] : models.find(({ id }) => id === body.model);
    if (model === undefined) {
      return Response.json({ error: "The plan doesn't include this AI model", reason: MODEL_NOT_IN_PLAN }, { status: 400 });
    }
    if (!this.credits.available) {
      return Response.json({ error: 'Your AI credits have run out', reason: CREDITS_EXHAUSTED, credits: this.credits }, { status: 402 });
    }
    const turn = this.turns.shift();
    if (turn === undefined) {
      throw new Error('the fake account service has no reply left');
    }
    if (typeof turn === 'function') {
      return turn();
    }
    const rates = model.credits_per_million;
    const charged = this.credits.unlimited ? 0 : microcredits(rates, {
      input: this.usage.input, cache_read: this.usage.cacheRead, cache_write: this.usage.cacheWrite, output: this.usage.output,
    });
    this.charge(charged);
    const message: ManagedMessage & { role: 'assistant' } = { role: 'assistant', parts: turn, providerContent: `fake-${this.requests.length}` };
    return Response.json({ message, model: model.id, usage: this.usage, chargedMicrocredits: charged, credits: this.credits } satisfies ManagedReply);
  };

  private charge(microcredits: number): void {
    const balance = this.credits.balanceMicrocredits - microcredits;
    this.credits = {
      ...this.credits,
      usedMicrocredits: this.credits.usedMicrocredits + microcredits,
      balanceMicrocredits: balance,
      available: this.credits.unlimited || balance > 0,
    };
  }
}
