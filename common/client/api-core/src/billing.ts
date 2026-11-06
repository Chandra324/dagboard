// Billing's calls and what they answer, for both editions: a subject's plan, as
// the backend's GetPlan answers it in JSON, the prices on sale through Stripe, with the single-user
// edition's credit packs, and the pages of Stripe's that Checkout and the billing portal
// open. The single-user app calls them on its account service, for the signed-in subscriber;
// studio's Billing page reaches the same paths of the billing service through the API gateway,
// for an org. The caller gives `send`, which adds its own sign-in.

import { formatsOr, localeTimeZone, t } from '@microquant/model/core/i18n/locale';

/** A plan, as the backend's GetPlan answers it in JSON: enums by name, an int64 as a string, a time in RFC 3339. */
export interface BillingPlan {
  /** The plan's id in the plans table, such as `pro`. */
  plan?: string;
  /** Where it was bought, such as `STRIPE` or `GOOGLE_CLOUD`; absent for the plan every subject has until it buys one. */
  source?: string;
  /** `ACTIVE`, `SUSPENDED` or `CANCELLED`. */
  state?: string;
  /** When the period paid for ends, for a plan that bills by period. */
  periodEnd?: string;
  /** Whether the plan ends then, rather than renewing. */
  endsAtPeriodEnd?: boolean;
  limits?: Record<string, string>;
}

/** A price on sale through Stripe, as the billing service answers it. */
export interface BillingOffer {
  price: string;
  /** The plan it buys in author. */
  plan: string;
  /** What it costs, in the currency's smallest unit, such as cents. */
  amount: number;
  /** The ISO currency code, in lower case. */
  currency: string;
  /** How often it bills, such as every 1 month. */
  interval: string;
  interval_count: number;
  /** Whether `amount` includes tax, from the account service, which reads it from Stripe. */
  taxInclusive?: boolean;
  /** The currencies it's sold in, its default first, from the account service. */
  currencies?: string[];
  /** What the plan allows, as its Stripe Product sets it, from the account service: storage in bytes. */
  storageBytes?: number;
  /** The dagboards it keeps, or null for no limit. */
  dagboards?: number | null;
  /** The managed AI's credits a month. */
  aiCreditsMonth?: number;
}

/**
 * A credit pack on sale through Stripe, as the account service answers it: whole credits,
 * bought once, which expire some months after the purchase, 12 unless its Stripe Product says
 * otherwise. The plan's monthly credits are spent first, then the packs',
 * soonest-expiring first.
 */
export interface CreditPack {
  price: string;
  /** The credits it adds, in the credits the assistant's panel shows. */
  credits: number;
  /** What it costs, in the currency's smallest unit, such as cents. */
  amount: number;
  /** The ISO currency code, in lower case. */
  currency: string;
  /** The months after the purchase that its credits expire. */
  expiryMonths?: number;
  /** Whether `amount` includes tax. */
  taxInclusive?: boolean;
  /** The currencies it's sold in, its default first. */
  currencies?: string[];
}

/** What's on sale: the plans' prices, and the credit packs. */
interface BillingCatalogue {
  prices: BillingOffer[];
  /** None from a service that sells no packs, or answers no `packs`, as an older one doesn't. */
  packs: CreditPack[];
}

/** Whether `value` is a credit pack as a page can show it. */
function isPack(value: unknown): value is CreditPack {
  const pack = value as Partial<CreditPack> | null;
  return (
    typeof pack === 'object' && pack !== null && typeof pack.price === 'string' && typeof pack.currency === 'string' &&
    typeof pack.credits === 'number' && pack.credits > 0 && typeof pack.amount === 'number' && pack.amount >= 0
  );
}

/** Stripe's hosts of its Checkout and billing portal pages: the only pages the calls open. */
export const STRIPE_PAGES: readonly string[] = ['checkout.stripe.com', 'billing.stripe.com'];

/** Whether `text` is one of Stripe's Checkout or billing portal pages. */
export function isStripePage(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && url.port === '' && STRIPE_PAGES.includes(url.hostname);
  } catch {
    return false;
  }
}

/** A refusal or a failure of a billing call, with its HTTP status and the reason it gave. */
export class BillingError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'BillingError';
    this.status = status;
  }
}

/** Sends a request to the billing service's `path`, with the caller's sign-in. */
export type BillingSend = (path: string, init: { method: 'GET' | 'POST'; body?: string; headers?: Record<string, string> }) => Promise<Response>;

/** The account service's billing routes, for the signed-in subscriber. */
const ACCOUNT_BILLING = {
  plan: '/v1/billing/plan',
  prices: '/v1/billing/prices',
  checkout: '/v1/billing/checkout',
  portal: '/v1/billing/portal',
} as const;

/** The calls for the signed-in subscriber's own plan. */
export interface BillingCalls {
  plan(): Promise<BillingPlan>;
  /** The Subscription's prices on sale, in `currency` where they're sold in it. */
  prices(currency?: string): Promise<BillingOffer[]>;
  /** The Subscription's prices and the credit packs on sale, in one call, in `currency` where they're sold in it. */
  catalogue(currency?: string): Promise<BillingCatalogue>;
  /**
   * Stripe Checkout's page, where the subscriber pays for `price`, a plan's or a credit pack's, in
   * `currency`, one the price is sold in, or Stripe's choice without it.
   */
  checkout(price: string, currency?: string): Promise<string>;
  /** Stripe's billing portal, where the subscriber changes the card, sees the invoices or cancels. */
  portal(): Promise<string>;
}

async function answerOf<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => undefined)) as { error?: unknown } | undefined;
  if (!response.ok || typeof body !== 'object' || body === null) {
    const reason = typeof body?.error === 'string' ? body.error : `Billing answered ${response.status}`;
    throw new BillingError(response.status, reason);
  }
  return body as T;
}

/** The calls on the account service's billing routes, through `send`. */
export function accountBilling(send: BillingSend): BillingCalls {
  const post = (path: string, body: object) =>
    send(path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  const page = async (response: Response) => {
    const { url } = await answerOf<{ url?: unknown }>(response);
    if (typeof url !== 'string' || !isStripePage(url)) {
      throw new BillingError(502, 'Billing answered a page that isn’t Stripe’s');
    }
    return url;
  };
  const catalogue = async (currency?: string): Promise<BillingCatalogue> => {
    const path = currency === undefined ? ACCOUNT_BILLING.prices : `${ACCOUNT_BILLING.prices}?currency=${encodeURIComponent(currency)}`;
    const { prices, packs } = await answerOf<{ prices?: unknown; packs?: unknown }>(await send(path, { method: 'GET' }));
    return {
      prices: Array.isArray(prices) ? (prices as BillingOffer[]) : [],
      packs: Array.isArray(packs) ? packs.filter(isPack) : [],
    };
  };
  return {
    plan: async () => answerOf<BillingPlan>(await send(ACCOUNT_BILLING.plan, { method: 'GET' })),
    prices: async (currency) => (await catalogue(currency)).prices,
    catalogue,
    checkout: async (price, currency) => page(await post(ACCOUNT_BILLING.checkout, { price, ...(currency !== undefined && { currency }) })),
    portal: async () => page(await post(ACCOUNT_BILLING.portal, {})),
  };
}

/** What a page shows of a plan. */
export interface PlanStatus {
  /** The plan's name, such as Pro, or Free for none. */
  name: string;
  state: 'Active' | 'Suspended' | 'Ended';
  /** When it renews or ends, such as "Renews on 22 November 2026", for a plan with a period that hasn't ended. */
  period?: string;
  /** Whether it was bought through Stripe, so Stripe's billing portal manages it. */
  stripe: boolean;
  /** Whether a subscription through Stripe can be bought: there's none bought anywhere, or it ended. */
  subscribe: boolean;
}

/** A plan's name as a page shows it: `pro` becomes Pro, and none Free. */
export function planName(plan: string | undefined): string {
  const id = plan?.trim() || 'free';
  return id === 'free' ? t('Free') : id[0]!.toUpperCase() + id.slice(1);
}

/** A day as a page shows it, such as 22 November 2026, in UTC, as Stripe bills, in the chosen formats once there are. */
export function dayText(time: string): string {
  return new Date(time).toLocaleDateString(formatsOr('en-GB'), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** What a page shows of `plan`. */
export function planStatus(plan: BillingPlan): PlanStatus {
  const state = plan.state === 'SUSPENDED' ? 'Suspended' : plan.state === 'CANCELLED' ? 'Ended' : 'Active';
  const source = plan.source ?? 'SOURCE_UNSPECIFIED';
  const period =
    plan.periodEnd && state !== 'Ended'
      ? plan.endsAtPeriodEnd
        ? t('Ends on {day}', { day: dayText(plan.periodEnd) })
        : t('Renews on {day}', { day: dayText(plan.periodEnd) })
      : undefined;
  return {
    name: source === 'SOURCE_UNSPECIFIED' ? t('Free') : planName(plan.plan),
    state,
    ...(period !== undefined && { period }),
    stripe: source === 'STRIPE',
    subscribe: source === 'SOURCE_UNSPECIFIED' || state === 'Ended',
  };
}

/** An amount in the currency's smallest unit, such as cents, as a page shows it, such as €9.00. */
export function moneyText(amount: number, currency: string): string {
  const code = currency.toUpperCase();
  try {
    const format = new Intl.NumberFormat(formatsOr('en-US'), { style: 'currency', currency: code });
    const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
    return format.format(amount / 10 ** digits);
  } catch {
    return `${amount} ${code}`;
  }
}

/**
 * After an amount, whether it includes tax, as the account service says: "incl. VAT" for a
 * tax-inclusive one, as in EUR and GBP, and "+ tax" for one Stripe Tax adds to at checkout, as in
 * USD; none where the service doesn't say, as the billing service's prices.
 */
export function taxMark({ taxInclusive }: { taxInclusive?: boolean }): string | undefined {
  return taxInclusive === undefined ? undefined : taxInclusive ? t('incl. VAT') : t('+ tax');
}

/** `text`, a price, followed by its tax mark, where it has one. */
const withTax = (text: string, priced: { taxInclusive?: boolean }) => {
  const mark = taxMark(priced);
  return mark === undefined ? text : t('{price} {tax}', { price: text, tax: mark });
};

/** A credit pack's or a plan's amount as a page shows it, with its tax mark, such as €13.00 incl. VAT or $10.00 + tax. */
export function priceText(priced: { amount: number; currency: string; taxInclusive?: boolean }): string {
  return withTax(moneyText(priced.amount, priced.currency), priced);
}

/** A price as a page shows it, such as €13.00 a month incl. VAT, or $90.00 every 12 months + tax. */
export function offerText(offer: BillingOffer): string {
  return withTax(
    t(
      '{price} {interval, select, day {{count, plural, =1 {a day} other {every # days}}} week {{count, plural, =1 {a week} other {every # weeks}}} year {{count, plural, =1 {a year} other {every # years}}} other {{count, plural, =1 {a month} other {every # months}}}}',
      { price: moneyText(offer.amount, offer.currency), interval: offer.interval, count: offer.interval_count },
    ),
    offer,
  );
}

/** The time zones of the UK and its Crown Dependencies, where buyers pay in pounds. */
const POUND_ZONES = new Set(['Europe/London', 'Europe/Belfast', 'Europe/Guernsey', 'Europe/Isle_of_Man', 'Europe/Jersey', 'GB', 'GB-Eire']);

/** The time zones of the EU's member states, and of the other places that use the euro, where buyers pay in euros. */
const EURO_ZONES = new Set([
  'Africa/Ceuta', 'America/Cayenne', 'America/Guadeloupe', 'America/Marigot', 'America/Martinique', 'America/Miquelon',
  'America/St_Barthelemy', 'Asia/Famagusta', 'Asia/Nicosia', 'Atlantic/Azores', 'Atlantic/Canary', 'Atlantic/Madeira', 'Eire',
  'Europe/Amsterdam', 'Europe/Andorra', 'Europe/Athens', 'Europe/Berlin', 'Europe/Bratislava', 'Europe/Brussels', 'Europe/Bucharest',
  'Europe/Budapest', 'Europe/Busingen', 'Europe/Copenhagen', 'Europe/Dublin', 'Europe/Helsinki', 'Europe/Lisbon', 'Europe/Ljubljana',
  'Europe/Luxembourg', 'Europe/Madrid', 'Europe/Malta', 'Europe/Mariehamn', 'Europe/Monaco', 'Europe/Nicosia', 'Europe/Paris',
  'Europe/Podgorica', 'Europe/Prague', 'Europe/Riga', 'Europe/Rome', 'Europe/San_Marino', 'Europe/Sofia', 'Europe/Stockholm',
  'Europe/Tallinn', 'Europe/Vatican', 'Europe/Vienna', 'Europe/Vilnius', 'Europe/Warsaw', 'Europe/Zagreb', 'Indian/Kerguelen',
  'Indian/Mayotte', 'Indian/Reunion', 'Poland', 'Portugal',
]);

/**
 * The currency a buyer pays in, by where they are, as their time zone says, the one chosen in
 * Settings → Language or the system's: pounds in the UK, euros in the EU and the euro's other
 * places, and dollars elsewhere. The prices route answers each price in it where the price is sold
 * in it, and else in the price's own.
 */
export function buyerCurrency(timeZone: string | undefined = localeTimeZone() ?? Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  return timeZone === undefined ? 'usd' : POUND_ZONES.has(timeZone) ? 'gbp' : EURO_ZONES.has(timeZone) ? 'eur' : 'usd';
}
