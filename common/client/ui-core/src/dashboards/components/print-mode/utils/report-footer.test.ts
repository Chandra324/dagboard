import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { describe, expect, test } from 'vitest';

import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';

import {
  dagboardTitle,
  inputText,
  madeWithText,
  pdfFileName,
  resultsText,
  variableText,
} from './report-footer.ts';

const variable = (v: Partial<NamedVariable>) =>
  ({ name: '', container: 'scalar', type: 'str', ...v }) as NamedVariable;

describe('variableText', () => {
  test('writes a scalar, a date in the locale, and nothing for no value', () => {
    expect(variableText(variable({ value: 'AAPL' }), 'en-US')).toBe('AAPL');
    expect(variableText(variable({ type: 'int', value: 12 }), 'en-US')).toBe(
      '12'
    );
    expect(
      variableText(
        variable({ type: 'date', value: new Date(Date.UTC(2025, 11, 31)) }),
        'en-US'
      )
    ).toBe('Dec 31, 2025');
    expect(
      variableText(
        variable({ type: 'date', value: new Date(Date.UTC(2025, 11, 31)) }),
        'de-DE'
      )
    ).toBe('31.12.2025');
    expect(variableText(variable({ value: null }), 'en-US')).toBe('');
  });

  test("writes a date input's day, its start in UTC, as that day, and a time in the chosen time zone", async () => {
    // 20:30 on Oct 28 in UTC is 05:30 on Oct 29 in Tokyo
    const evening = new Date(Date.UTC(2026, 9, 28, 20, 30));
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    try {
      expect(variableText(variable({ type: 'date', value: new Date(Date.UTC(2026, 9, 28)) }), 'en-US')).toBe('Oct 28, 2026');
      expect(variableText(variable({ type: 'datetime', value: evening }), 'en-US')).toMatch(/^Oct 29, 2026, 5:30\sAM$/);
    } finally {
      await chooseLocale(ENGLISH);
    }
  });

  test('writes a number as its input shows it, and a boolean as a word, in the chosen formats and language', async () => {
    expect(variableText(variable({ type: 'float', value: 0.05 }), 'en-US')).toBe('0.05');
    expect(variableText(variable({ type: 'bool', value: true }), 'en-US')).toBe('Yes');
    expect(variableText(variable({ type: 'bool', value: false }), 'en-US')).toBe('No');
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    try {
      expect(variableText(variable({ type: 'float', value: 0.05 }), 'de-DE')).toBe('0,05');
      expect(variableText(variable({ type: 'float', container: 'array', value: [1.5, 2] }), 'de-DE')).toBe('1,5; 2');
    } finally {
      await chooseLocale(ENGLISH);
    }
  });

  test('names the first six items of a list, and counts the rest', () => {
    const value = ['AUD', 'CAD', 'CHF', 'GBP', 'JPY', 'NOK', 'NZD', 'SEK'];
    expect(variableText(variable({ container: 'array', value }), 'en-US')).toBe(
      'AUD, CAD, CHF, GBP, JPY, NOK and 2 more'
    );
    expect(
      variableText(
        variable({ container: 'array', value: ['AUD', 'CAD'] }),
        'en-US'
      )
    ).toBe('AUD, CAD');
  });

  test("writes a table's first column that isn't its index, and a map's entries", () => {
    expect(
      variableText(
        variable({
          container: 'dataframe',
          value: [
            { name: 'i', type: 'int', isIndex: true, values: [0, 1] },
            { name: 'symbol', type: 'str', values: ['AAPL', 'MSFT'] },
          ],
        }),
        'en-US'
      )
    ).toBe('AAPL, MSFT');
    expect(
      variableText(
        variable({
          container: 'scalarmap',
          value: [
            ['fund', 'AlphaFund'],
            ['days', 20],
          ],
        }),
        'en-US'
      )
    ).toBe('fund: AlphaFund, days: 20');
  });
});

describe('inputText', () => {
  test("joins an input's values with a dash, as a date range's two dates, and leaves out empty ones", () => {
    const date = (d: Date) => variable({ type: 'date', value: d });
    expect(
      inputText(
        [date(new Date(Date.UTC(2024, 6, 1))), date(new Date(Date.UTC(2025, 11, 31)))],
        'en-US'
      )
    ).toBe('Jul 1, 2024 – Dec 31, 2025');
    expect(inputText([variable({ value: null })], 'en-US')).toBe('');
  });
});

describe('resultsText', () => {
  test('is the time of the last results, else says the snapshot shows, else that there are none', () => {
    const at = new Date(2026, 9, 20, 9, 5).getTime();
    expect(resultsText(at, true, 'en-US')).toMatch(
      /^Results of Oct 20, 2026, 9:05\sAM$/
    );
    expect(resultsText(null, true, 'en-US')).toBe(
      "The snapshot's results: the dagboard hasn't computed yet"
    );
    expect(resultsText(null, false, 'en-US')).toBe('No results yet');
  });
});

test('madeWithText credits the name it is given', () => {
  expect(madeWithText('dagboard.ai')).toBe('Made with dagboard.ai');
});

describe('dagboardTitle', () => {
  test('is the name of a saved dagboard, and "Untitled Dagboard" for one not saved yet', () => {
    expect(dagboardTitle('prices')).toBe('prices');
    expect(dagboardTitle(NEW_PAGE_ID)).toBe('Untitled Dagboard');
  });
});

describe('pdfFileName', () => {
  test("is the title with .pdf, with what a file name can't hold made _", () => {
    expect(pdfFileName('prices')).toBe('prices.pdf');
    expect(pdfFileName('Untitled Dagboard')).toBe('Untitled Dagboard.pdf');
    expect(pdfFileName('Q3: P/L <draft>?')).toBe('Q3_ P_L _draft_.pdf');
    expect(pdfFileName('a\\b|c*"d"')).toBe('a_b_c_d_.pdf');
    expect(pdfFileName('tab\there')).toBe('tab_here.pdf');
    expect(pdfFileName('Résumé 2026')).toBe('Résumé 2026.pdf');
  });

  test("drops the dots and spaces a file name can't start or end with, and names an empty one", () => {
    expect(pdfFileName('  .hidden. ')).toBe('hidden.pdf');
    expect(pdfFileName('...')).toBe('Untitled Dagboard.pdf');
    expect(pdfFileName('')).toBe('Untitled Dagboard.pdf');
  });
});
