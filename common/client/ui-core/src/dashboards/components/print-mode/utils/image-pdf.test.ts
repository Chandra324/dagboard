import { describe, expect, test, vi } from 'vitest';

import { headerFooterPlacement, placeholderValues } from './image-pdf.ts';

describe('headerFooterPlacement', () => {
  test("puts a header's texts on a line near the page's top, a tenth of an inch from its sides", () => {
    expect(headerFooterPlacement('left', 'header', 11, 8.5)).toEqual([0.1, 0.2, 'left']);
    expect(headerFooterPlacement('center', 'header', 11, 8.5)).toEqual([5.5, 0.2, 'center']);
    expect(headerFooterPlacement('right', 'header', 11, 8.5)).toEqual([10.9, 0.2, 'right']);
  });

  test("puts a footer's texts on a line a tenth of an inch above the page's bottom", () => {
    expect(headerFooterPlacement('left', 'footer', 8.5, 11)).toEqual([0.1, 10.9, 'left']);
  });

  test('has no place for another key', () => {
    expect(headerFooterPlacement('middle', 'footer', 8.5, 11)).toBeUndefined();
  });
});

describe('placeholderValues', () => {
  test("give the dagboard's name, the page and the page count", () => {
    vi.stubGlobal('window', {
      location: { origin: 'https://example.com', pathname: '/d/prices' },
    });
    try {
      expect(placeholderValues('prices', 2, 3)).toMatchObject({
        dashboardName: 'prices',
        pageCount: '2 of 3',
        currentUrl: 'https://example.com/d/prices',
        page: '2',
        totalPages: '3',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
