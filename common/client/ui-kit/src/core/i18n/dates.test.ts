// The date pickers' locale, first day of the week and the field's day in the chosen formats.
import { describe, expect, it } from 'vitest';

import { completeRangeTyping, dayFormat, firstDayOfWeek, pickerLocale, timeFormat } from './dates.ts';

describe('pickerLocale', () => {
  it("names dayjs' locale for the app's languages, and English for the rest", () => {
    expect(['de', 'es', 'fr', 'it', 'pt', 'en', 'en-XA', 'ja'].map(pickerLocale)).toEqual(['de', 'es', 'fr', 'it', 'pt', 'en', 'en', 'en']);
  });
});

describe('firstDayOfWeek', () => {
  it("starts the week on the formats' locale's first day: Monday in Europe, Sunday in the US and Brazil", () => {
    expect(['de-DE', 'fr-FR', 'es-ES', 'it-IT', 'en-GB', 'de'].map((locale) => firstDayOfWeek(locale))).toEqual([1, 1, 1, 1, 1, 1]);
    expect(['en-US', 'pt-BR'].map((locale) => firstDayOfWeek(locale))).toEqual([0, 0]);
  });
});

describe('dayFormat and timeFormat', () => {
  it("write the day in the formats' order, and the time in their clock", () => {
    expect(dayFormat('en-US')).toBe('MM/DD/YYYY');
    expect(dayFormat('en-GB')).toBe('DD/MM/YYYY');
    expect(dayFormat('de-DE')).toBe('DD.MM.YYYY');
    expect(dayFormat('sv-SE')).toBe('YYYY-MM-DD');
    expect(timeFormat('en-US')).toBe('hh:mm:ss A');
    expect(timeFormat('de-DE')).toBe('HH:mm:ss');
  });
});

describe('completeRangeTyping', () => {
  it("puts in the formats' separators and the range's dash as the days are typed, and stops at the second's end", () => {
    const typing = (input: string, format: string) => completeRangeTyping(input, format);
    expect(['03', '03/10', '03/10/2025', '03/10/2025 - 04', '03/10/2025 - 04/10', '03/10/2025 - 04/10/20259'].map((input) => typing(input, 'DD/MM/YYYY'))).toEqual([
      '03/', '03/10/', '03/10/2025 - ', '03/10/2025 - 04/', '03/10/2025 - 04/10/', '03/10/2025 - 04/10/2025',
    ]);
    expect(['03', '03.10', '03.10.2025', '0', '03.1'].map((input) => typing(input, 'DD.MM.YYYY'))).toEqual(['03.', '03.10.', '03.10.2025 - ', '0', '03.1']);
    expect(['2025', '2025-10', '2025-10-03'].map((input) => typing(input, 'YYYY-MM-DD'))).toEqual(['2025-', '2025-10-', '2025-10-03 - ']);
  });
});
