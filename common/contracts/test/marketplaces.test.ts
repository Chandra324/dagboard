import { describe, expect, it } from 'vitest';
import { MARKETPLACES, listedMarketplaces, marketplaceOf, marketplacesProblems, type MarketplacesTable } from '../src/marketplaces.ts';

/** A list with Google Cloud's listing live and AWS's coming. */
const list = (): MarketplacesTable => ({
  marketplaces: [
    { id: 'gcp', title: 'Google Cloud Marketplace', url: 'https://console.cloud.google.com/marketplace/product/microquant/dagboard' },
    { id: 'aws', title: 'AWS Marketplace', url: null },
  ],
});

describe('the marketplaces', () => {
  it('load as the pages read them', () => {
    expect(marketplacesProblems(MARKETPLACES)).toEqual([]);
  });

  it("are Google Cloud's, AWS's and Azure's, by their ids", () => {
    expect(MARKETPLACES.marketplaces.map(({ id, title }) => [id, title])).toEqual([
      ['gcp', 'Google Cloud Marketplace'],
      ['aws', 'AWS Marketplace'],
      ['azure', 'Azure Marketplace'],
    ]);
  });

  it('have no listing live yet', () => {
    expect(listedMarketplaces()).toEqual([]);
  });

  it('find a marketplace by its id', () => {
    expect(marketplaceOf('gcp')?.title).toBe('Google Cloud Marketplace');
    expect(marketplaceOf('AWS')).toBeUndefined();
    expect(marketplaceOf('stripe')).toBeUndefined();
    expect(marketplaceOf(undefined)).toBeUndefined();
  });

  it('list those whose listings are live', () => {
    expect(listedMarketplaces(list()).map((marketplace) => marketplace.id)).toEqual(['gcp']);
  });

  it('tell what is wrong with a list', () => {
    expect(marketplacesProblems(list())).toEqual([]);
    const bad = list();
    bad.marketplaces.push(
      { id: 'gcp', title: ' ', url: 'http://example.com/listing' },
      { id: 'Shop', title: 'Shop', url: 'https://user:pass@example.com/' },
      { id: 'az', title: 'Azure Marketplace', url: 'not a url' },
    );
    expect(marketplacesProblems(bad)).toEqual([
      'the marketplace gcp is listed twice',
      'the marketplace gcp has no title',
      "the marketplace gcp's listing http://example.com/listing isn't an https:// address",
      "the id Shop isn't 2 to 10 lower-case letters and digits",
      "the marketplace Shop's listing https://user:pass@example.com/ isn't an https:// address",
      "the marketplace az's listing not a url isn't an https:// address",
    ]);
  });
});
