// @vitest-environment jsdom
// Pro & Enterprise, on the app's harness: Learn more opens it in the app, and it shows
// the tiers beyond free, Individual coming soon and Pro and Enterprise by invitation,
// with no marketplace link while they are, the clouds' marketplaces as coming on a tier
// that's open, no price, sign-up or payment in a build with no sign-in, and "Tell me when
// it's ready" only once the config has a Discord.
import { OFFERS } from '@microquant/contracts/offers';
import { describe, expect, it } from 'vitest';
import { APP_CONFIG } from '../src/config.ts';
import { click, eventually, find, openApp } from './app.tsx';

/** The page, without the sidebar. */
const page = () => document.getElementById('pro-title')!.closest<HTMLElement>('.mantine-ScrollArea-root')!;
const tiers = () => [...page().querySelectorAll<HTMLElement>('[data-tier]')];
const textOf = (element: Element | null | undefined) => element?.textContent?.trim();

describe('Pro & Enterprise', () => {
  it('opens from Learn more, with its Upcoming badge, in the app', async () => {
    const { router } = await openApp('/');
    const learnMore = await eventually(() => {
      const found = [...document.querySelectorAll('[data-testid="sidebar"] button')].find((button) => button.textContent?.trim().startsWith('Learn more'));
      expect(found).toBeDefined();
      return found!;
    });
    await click(learnMore);
    const item = await eventually(() => {
      const found = [...document.querySelectorAll('[role="menuitem"]')].find((it) => textOf(it.querySelector('.mantine-Menu-itemLabel')) === 'Pro & Enterprise');
      expect(found).toBeDefined();
      return found!;
    });
    expect(textOf(item.querySelector('.mantine-Menu-itemSection[data-position="right"]'))).toBe('Upcoming');
    expect(item.getAttribute('target')).toBeNull();
    await click(item);
    await eventually(() => expect(router.state.location.pathname).toBe('/pro'));
    const title = await find('h1', 'Intelligible AI Data Apps');
    // Its key word in the logo's teal, as bold as the rest of the title
    expect([...title.querySelectorAll<HTMLElement>('.app-key')].map((key) => [key.textContent, key.style.color, key.style.fontWeight])).toEqual([
      ['Intelligible', 'var(--app-key)', 'inherit'],
    ]);
  });

  it('shows three tiers beyond free, Individual, Pro and Enterprise, in one row, Individual coming soon and the others by invitation', async () => {
    await openApp('/pro');
    await find('#pro-title');
    expect(textOf(document.getElementById('pro-tiers-title'))).toBe('Three ways to use dagboard.ai, beyond free');
    expect(tiers().map((tier) => tier.dataset.tier)).toEqual(['individual', 'pro', 'enterprise']);
    expect(tiers().map((tier) => textOf(tier.querySelector('h3')))).toEqual(['Individual', 'Pro', 'Enterprise']);
    expect(tiers().map((tier) => textOf(tier.querySelector('.mantine-Badge-root')))).toEqual(['Coming soon', 'By invitation', 'By invitation']);
    expect(textOf(document.getElementById('pro-tiers-title')?.nextElementSibling)).toBe(
      'dagboard.ai is free in your browser, with no sign-up. Individual is on its way, and Pro and Enterprise start by invitation: there are no prices yet.',
    );
    // a build with no sign-in has no request
    expect(page().querySelectorAll('[data-testid="tier-request"], [data-testid="tier-request-sign-in"]')).toHaveLength(0);
    expect(new Set(tiers().map((tier) => tier.parentElement)).size).toBe(1);
  });

  it("lists Enterprise's five items beyond Pro's", async () => {
    await openApp('/pro');
    await find('#pro-title');
    const enterprise = tiers().find((tier) => tier.dataset.tier === 'enterprise')!;
    expect(enterprise.textContent).toContain('Everything in Pro, plus:');
    expect(enterprise.querySelectorAll('li')).toHaveLength(5);
  });

  it('names no marketplace while Pro and Enterprise are by invitation', async () => {
    await openApp('/pro');
    await find('#pro-title');
    expect(page().querySelectorAll('[data-marketplaces]')).toHaveLength(0);
  });

  it('offers a tier that opens through Google Cloud Marketplace and AWS Marketplace, as coming', async () => {
    OFFERS.offers.pro = 'open';
    try {
      await openApp('/pro');
      await find('#pro-title');
      expect(Object.fromEntries(tiers().map((tier) => [tier.dataset.tier, textOf(tier.querySelector('[data-marketplaces]'))]))).toEqual({
        individual: undefined,
        pro: 'Through Google Cloud Marketplace and AWS MarketplaceComing',
        enterprise: undefined,
      });
      expect(tiers().map((tier) => textOf(tier.querySelector('.mantine-Badge-root')))).toEqual(['Coming soon', 'Coming soon', 'By invitation']);
      expect(page().textContent).toContain('Individual is on its way, and Enterprise starts by invitation: there are no prices yet.');
    } finally {
      OFFERS.offers.pro = 'invite';
    }
  });

  it("has no price, sign-up or payment, links only to the app's home and the config's Discord, and hides its pictures from screen readers", async () => {
    await openApp('/pro');
    await find('#pro-title');
    expect(page().textContent).not.toMatch(/[$€£¥]\s?\d|\d\s?(USD|EUR|GBP)\b|\bper (month|year|user|seat)\b|\/(mo|month|yr|year)\b/i);
    expect(page().querySelectorAll('form, input, select, textarea')).toHaveLength(0);
    expect([...new Set([...page().querySelectorAll('a')].map((link) => link.getAttribute('href')))].sort()).toEqual(['/', APP_CONFIG.discordUrl]);
    const pictures = [...page().querySelectorAll('svg[data-picture]')];
    expect(pictures).toHaveLength(7);
    for (const picture of pictures) expect(picture.getAttribute('aria-hidden')).toBe('true');
  });

  it("opens the config's Discord to say when it's ready, only once the config has one", async () => {
    await openApp('/pro');
    await find('#pro-title');
    const tellMe = [...page().querySelectorAll('a')].filter((link) => link.textContent?.includes("Tell me when it's ready"));
    expect(tellMe.map((link) => [link.getAttribute('href'), link.getAttribute('target')])).toEqual([
      ['https://discord.gg/JAra84ZFuR', '_blank'],
      ['https://discord.gg/JAra84ZFuR', '_blank'],
    ]);

    const discordUrl = APP_CONFIG.discordUrl;
    delete APP_CONFIG.discordUrl;
    try {
      await openApp('/pro');
      await find('#pro-title');
      expect(page().textContent).not.toContain("Tell me when it's ready");
    } finally {
      APP_CONFIG.discordUrl = discordUrl;
    }
  });
});
