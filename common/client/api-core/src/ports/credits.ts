// The managed AI credits that the assistant's questions are charged to.

/**
 * The managed AI credits of an org or a subscriber, in credits, 100 to the pound, as the server's
 * ledger keeps them for the current period.
 */
export interface AssistantCredits {
  /** The plan whose allowance applies, whose models the rate card lists. */
  plan: string;
  /** Whether the allowance has no limit, as Enterprise's: questions never stop for credits. */
  unlimited: boolean;
  /** The period's allowance, which doesn't carry over: 0 when it's unlimited. */
  allowance: number;
  /** What the period's questions have cost, everyone's in the org together. */
  used: number;
  /** What's left: the allowance not used, and the credits bought. 0 when it's unlimited. */
  balance: number;
  /**
   * The credits from one-off packs that are left, where the edition keeps them apart from the
   * period's allowance, as the single-user edition does: the rest of the balance is
   * the period's. Without it, the balance isn't split.
   */
  banked?: number;
  /**
   * The packs' credits that are left, each pack's with its expiry, soonest-expiring first, the
   * order questions spend them in, after the period's allowance. Without it, the service
   * doesn't list them.
   */
  packs?: AssistantPackCredits[];
  /** Whether a question may start: the allowance is unlimited, or the balance is above 0. */
  available: boolean;
  /** When the period ends, and the allowance starts again, in RFC 3339. */
  periodEnd?: string;
}

/** What's left of one credit pack, and when it expires, in RFC 3339. */
export interface AssistantPackCredits {
  credits: number;
  purchased: string;
  expires: string;
}
