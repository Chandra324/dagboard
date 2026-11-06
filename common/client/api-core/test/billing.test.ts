// Billing's calls on the account service, through a fake `send`, and what a page shows of a plan
// and a price.
import { describe, expect, it } from 'vitest';
import { accountBilling, BillingError, buyerCurrency, isStripePage, offerText, planName, planStatus, priceText, taxMark, type BillingSend } from '../src/billing.ts';

/** A `send` that answers each path, and records what it was sent. */
function fakeSend(answers: Record<string, Response | (() => Response)>) {
  const sent: { path: string; method: string; body?: unknown }[] = [];
  const send: BillingSend = async (path, init) => {
    sent.push({ path, method: init.method, ...(init.body !== undefined && { body: JSON.parse(init.body) as unknown }) });
    const answer = answers[path];
    return typeof answer === 'function' ? answer() : (answer ?? Response.json({ error: 'Not found' }, { status: 404 }));
  };
  return { send, sent };
}

describe('accountBilling', () => {
  it("asks the account service's routes, for the subscriber's own plan", async () => {
    const { send, sent } = fakeSend({
      '/v1/billing/plan': Response.json({ plan: 'pro', source: 'STRIPE', state: 'ACTIVE' }),
      '/v1/billing/prices': Response.json({ prices: [{ price: 'price_solo', plan: 'pro', amount: 900, currency: 'eur', interval: 'month', interval_count: 1 }] }),
      '/v1/billing/checkout': Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_1' }),
      '/v1/billing/portal': Response.json({ url: 'https://billing.stripe.com/p/session/bps_1' }),
    });
    const billing = accountBilling(send);
    expect(await billing.plan()).toEqual({ plan: 'pro', source: 'STRIPE', state: 'ACTIVE' });
    expect((await billing.prices()).map((offer) => offer.price)).toEqual(['price_solo']);
    expect(await billing.checkout('price_solo')).toBe('https://checkout.stripe.com/c/pay/cs_1');
    expect(await billing.portal()).toBe('https://billing.stripe.com/p/session/bps_1');
    expect(sent).toEqual([
      { path: '/v1/billing/plan', method: 'GET' },
      { path: '/v1/billing/prices', method: 'GET' },
      { path: '/v1/billing/checkout', method: 'POST', body: { price: 'price_solo' } },
      { path: '/v1/billing/portal', method: 'POST', body: {} },
    ]);
  });

  it('rejects with the reason and status of a refusal, and a page that isn’t Stripe’s', async () => {
    const { send } = fakeSend({
      '/v1/billing/checkout': Response.json({ error: 'This is bought already: change it in the billing portal' }, { status: 409 }),
      '/v1/billing/portal': Response.json({ url: 'https://evil.example/p' }),
      '/v1/billing/plan': () => new Response('<html>', { status: 502 }),
    });
    const billing = accountBilling(send);
    await expect(billing.checkout('price_solo')).rejects.toEqual(new BillingError(409, 'This is bought already: change it in the billing portal'));
    await expect(billing.portal()).rejects.toMatchObject({ status: 502 });
    await expect(billing.plan()).rejects.toMatchObject({ status: 502, message: 'Billing answered 502' });
  });

  it('reads the credit packs beside the prices, and starts a pack’s Checkout as a plan’s', async () => {
    const pack = { price: 'price_pack_500', credits: 500, amount: 500, currency: 'eur' };
    const { send, sent } = fakeSend({
      '/v1/billing/prices': Response.json({
        prices: [{ price: 'price_solo', plan: 'pro', amount: 900, currency: 'eur', interval: 'month', interval_count: 1 }],
        // a malformed pack is left out
        packs: [pack, { price: 'price_odd', credits: 'many', amount: 100, currency: 'eur' }, null],
      }),
      '/v1/billing/checkout': Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_pack' }),
    });
    const billing = accountBilling(send);
    const catalogue = await billing.catalogue();
    expect(catalogue.prices.map((offer) => offer.price)).toEqual(['price_solo']);
    expect(catalogue.packs).toEqual([pack]);
    expect(await billing.checkout('price_pack_500')).toBe('https://checkout.stripe.com/c/pay/cs_pack');
    expect(sent).toEqual([
      { path: '/v1/billing/prices', method: 'GET' },
      { path: '/v1/billing/checkout', method: 'POST', body: { price: 'price_pack_500' } },
    ]);
  });

  it("asks for the buyer's currency, and starts Checkout in the one the price was answered in", async () => {
    const { send, sent } = fakeSend({
      '/v1/billing/prices?currency=gbp': Response.json({ prices: [], packs: [{ price: 'price_pack_500', credits: 500, amount: 600, currency: 'gbp', taxInclusive: true }] }),
      '/v1/billing/checkout': Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_gbp' }),
    });
    const billing = accountBilling(send);
    expect((await billing.catalogue('gbp')).packs.map((pack) => pack.currency)).toEqual(['gbp']);
    expect(await billing.checkout('price_pack_500', 'gbp')).toBe('https://checkout.stripe.com/c/pay/cs_gbp');
    expect(sent).toEqual([
      { path: '/v1/billing/prices?currency=gbp', method: 'GET' },
      { path: '/v1/billing/checkout', method: 'POST', body: { price: 'price_pack_500', currency: 'gbp' } },
    ]);
  });

  it('reads a service with no `packs`, as one older than the packs, as selling none', async () => {
    const { send } = fakeSend({
      '/v1/billing/prices': () => Response.json({ prices: [{ price: 'price_solo', plan: 'pro', amount: 900, currency: 'eur', interval: 'month', interval_count: 1 }] }),
    });
    const billing = accountBilling(send);
    expect((await billing.catalogue()).packs).toEqual([]);
    expect((await billing.prices()).map((offer) => offer.price)).toEqual(['price_solo']);
  });

  it("opens only Stripe's own pages", () => {
    expect(isStripePage('https://checkout.stripe.com/c/pay/cs_1')).toBe(true);
    expect(isStripePage('https://billing.stripe.com/p/session/bps_1')).toBe(true);
    for (const page of ['http://checkout.stripe.com/c/pay/cs_1', 'https://checkout.stripe.com:8443/c', 'https://checkout.stripe.com.evil.example/', 'https://stripe.com/', 'javascript:alert(1)', 'not a url']) {
      expect(isStripePage(page), page).toBe(false);
    }
  });
});

describe('planStatus', () => {
  it('shows a Stripe plan in use, with when it renews or ends', () => {
    expect(planStatus({ plan: 'pro', source: 'STRIPE', state: 'ACTIVE', periodEnd: '2026-11-23T12:00:00Z' })).toEqual({
      name: 'Pro', state: 'Active', period: 'Renews on 23 November 2026', stripe: true, subscribe: false,
    });
    expect(planStatus({ plan: 'pro', source: 'STRIPE', state: 'ACTIVE', periodEnd: '2026-11-23T12:00:00Z', endsAtPeriodEnd: true }).period).toBe('Ends on 23 November 2026');
  });

  it("shows a suspended one, an ended one, which may subscribe again, and none bought, as Free", () => {
    expect(planStatus({ plan: 'pro', source: 'STRIPE', state: 'SUSPENDED', periodEnd: '2026-11-23T12:00:00Z' })).toMatchObject({ state: 'Suspended', stripe: true, subscribe: false });
    expect(planStatus({ plan: 'pro', source: 'STRIPE', state: 'CANCELLED', periodEnd: '2026-11-23T12:00:00Z' })).toEqual({ name: 'Pro', state: 'Ended', stripe: true, subscribe: true });
    expect(planStatus({ plan: 'enterprise', state: 'ACTIVE' })).toEqual({ name: 'Free', state: 'Active', stripe: false, subscribe: true });
    expect(planStatus({ plan: 'pro', source: 'GOOGLE_CLOUD', state: 'ACTIVE' })).toMatchObject({ name: 'Pro', stripe: false, subscribe: false });
  });

  it('names plans and prices', () => {
    expect([planName('pro'), planName(undefined), planName(' ')]).toEqual(['Pro', 'Free', 'Free']);
    expect(offerText({ price: 'p', plan: 'pro', amount: 900, currency: 'eur', interval: 'month', interval_count: 1 })).toBe('€9.00 a month');
    expect(offerText({ price: 'p', plan: 'pro', amount: 9000, currency: 'usd', interval: 'month', interval_count: 12 })).toBe('$90.00 every 12 months');
    expect(offerText({ price: 'p', plan: 'pro', amount: 900, currency: 'jpy', interval: 'year', interval_count: 1 })).toBe('¥900 a year');
  });

  it("marks an amount by the service's tax flag, never by its currency", () => {
    const plus = { price: 'p', plan: 'plus', amount: 1300, currency: 'eur', interval: 'month', interval_count: 1 };
    expect(offerText({ ...plus, taxInclusive: true })).toBe('€13.00 a month incl. VAT');
    expect(offerText({ ...plus, amount: 1000, currency: 'usd', taxInclusive: false })).toBe('$10.00 a month + tax');
    expect(offerText({ ...plus, taxInclusive: false })).toBe('€13.00 a month + tax');
    expect(priceText({ amount: 600, currency: 'gbp', taxInclusive: true })).toBe('£6.00 incl. VAT');
    expect(priceText({ amount: 500, currency: 'usd', taxInclusive: false })).toBe('$5.00 + tax');
    expect([taxMark({}), priceText({ amount: 500, currency: 'usd' })]).toEqual([undefined, '$5.00']);
  });
});

describe('buyerCurrency', () => {
  it('is pounds in the UK, euros in the EU and where the euro is used, and dollars elsewhere', () => {
    expect(['Europe/London', 'Europe/Jersey'].map(buyerCurrency)).toEqual(['gbp', 'gbp']);
    expect(['Europe/Rome', 'Europe/Dublin', 'Atlantic/Canary', 'Europe/Warsaw', 'Europe/Monaco'].map(buyerCurrency)).toEqual(['eur', 'eur', 'eur', 'eur', 'eur']);
    expect(['Indian/Reunion', 'America/Martinique', 'America/Cayenne', 'Indian/Mayotte', 'America/St_Barthelemy'].map(buyerCurrency)).toEqual(['eur', 'eur', 'eur', 'eur', 'eur']);
    expect(['America/New_York', 'Asia/Tokyo', 'Europe/Zurich', 'UTC'].map(buyerCurrency)).toEqual(['usd', 'usd', 'usd', 'usd']);
  });
});
