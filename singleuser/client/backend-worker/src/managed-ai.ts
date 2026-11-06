// A subscriber's managed AI: a signed-in subscriber's keyed calls carry their
// Firebase ID token and the account service's origin in place of a key, and the monoserver's
// managed engine asks the service's route, which charges their credits
// (@microquant/contracts/managed-ai), with the model they chose. The source is the one the user
// chose in Settings → AI: without a choice, the user's own key once it's set, which is
// never charged; and a source that can't answer, the key unset or no one signed in, gives way to the
// other. The app gives the subscriber's sign-in (AccountAccess), whose token it reads at each call,
// and only while it has a session: free use loads nothing for it and makes no request. The credits
// are read with api-core's shared call (@microquant/api-core/managed-ai).

import type { AssistantCredits } from '@microquant/api-core';
import { managedCredits } from '@microquant/api-core/managed-ai';
import { AI_KEY_METADATA, AI_MODEL_METADATA } from '@microquant/contracts/assistant';
import { AI_ACCOUNT_SERVICE_METADATA, AI_ACCOUNT_TOKEN_METADATA } from '@microquant/contracts/managed-ai';
import type { AiChoice } from './assistant-key.ts';

/** The user's key, as the calls carry it, and their choice of source and model. */
interface KeyAccess {
  /** The key's metadata: none without a key. */
  metadata(): Record<string, string>;
  choice(): AiChoice;
}

/** The subscriber's sign-in, as the app gives it. */
export interface AccountAccess {
  /** The account service's origin, such as https://api.dagboard.ai. */
  service: string;
  /**
   * A fresh Firebase ID token of the signed-in subscriber, whose email is verified, or null when no
   * one is. It loads nothing, and asks nothing, while the browser has no session.
   */
  idToken(): Promise<string | null>;
}

/** The metadata of the keyed calls: the user's key, or the subscriber's sign-in. */
export class AiAccess {
  private readonly key: KeyAccess;
  private readonly account?: AccountAccess;
  private readonly fetch: typeof fetch;

  constructor(key: KeyAccess, account?: AccountAccess, fetcher: typeof fetch = (input, init) => globalThis.fetch(input, init)) {
    this.key = key;
    this.account = account;
    this.fetch = fetcher;
  }

  /** Whether the app offers sign-in, so the assistant may read a subscriber's credits. */
  get offersCredits(): boolean {
    return this.account !== undefined;
  }

  /**
   * The user's key, its vendor and its model, or the subscriber's token, the service and the model
   * on the rate card: `model`, the one picked in the assistant's panel, or else the one chosen in
   * Settings, if any. The key's, with no one signed in, and none with neither.
   */
  async metadata(model?: string): Promise<Record<string, string>> {
    const own = this.key.metadata();
    if (this.usesKey(own) || this.account === undefined) {
      return own;
    }
    const token = await this.account.idToken();
    if (token === null) {
      return own;
    }
    const chosen = model ?? this.key.choice().creditsModel;
    return {
      [AI_ACCOUNT_TOKEN_METADATA]: token, [AI_ACCOUNT_SERVICE_METADATA]: this.account.service,
      ...(chosen !== undefined && { [AI_MODEL_METADATA]: chosen }),
    };
  }

  /**
   * The subscriber's credits, which the questions are charged to, or null when they aren't: with
   * the user's own key in use, or with no one signed in.
   */
  async credits(): Promise<AssistantCredits | null> {
    return this.usesKey(this.key.metadata()) ? null : this.accountCredits();
  }

  /** The subscriber's credits, whichever source is in use, or null with no one signed in. */
  async accountCredits(): Promise<AssistantCredits | null> {
    if (this.account === undefined) {
      return null;
    }
    const token = await this.account.idToken();
    if (token === null) {
      return null;
    }
    const { service } = this.account;
    return managedCredits((path) => this.fetch(new URL(path, service), { headers: { authorization: `Bearer ${token}` }, credentials: 'omit' }));
  }

  // The key answers once it's set, unless the user chose the credits
  private usesKey(own: Record<string, string>): boolean {
    return own[AI_KEY_METADATA] !== undefined && this.key.choice().source !== 'credits';
  }
}
