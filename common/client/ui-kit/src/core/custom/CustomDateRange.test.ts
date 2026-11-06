import { describe, expect, it } from 'vitest';

import { clickSelection, parseRangeText } from './CustomDateRange.tsx';

/** The text a click selects in `text`, at the cursor before `at`'s first character. */
function selected(text: string, at: string, clicks: number, offset = 0): string {
  const { start, end } = clickSelection(text, text.indexOf(at) + offset, clicks);
  return text.slice(start, end);
}

describe('a click in the range', () => {
  it('selects the month, day or year under it in MM/DD/YYYY', () => {
    const text = '10/03/2025 - 10/31/2025';
    expect(selected(text, '10/03', 0, 1)).toBe('10');
    expect(selected(text, '03/', 0, 1)).toBe('03');
    expect(selected(text, '2025 -', 0, 2)).toBe('2025');
    expect(selected(text, '31', 0, 1)).toBe('31');
    expect(selected(text, '/2025', 0, 3)).toBe('2025');
  });

  it('selects the year, month or day under it in YYYY-MM-DD', () => {
    const text = '2025-10-03 - 2025-10-31';
    expect(selected(text, '2025', 0, 2)).toBe('2025');
    expect(selected(text, '10-03', 0, 1)).toBe('10');
    expect(selected(text, '03 ', 0, 1)).toBe('03');
    expect(selected(text, '31', 0, 0)).toBe('31');
  });

  it('selects the next number from a separator, in the Korean format', () => {
    const text = '2025. 10. 03. - 2025. 10. 31.';
    expect(selected(text, '. 10', 0, 1)).toBe('10');
    expect(selected(text, '03', 0, 1)).toBe('03');
    expect(selected(text, ' - ', 0, 1)).toBe('2025');
    expect(selected(text, '31', 0, 2)).toBe('31');
  });

  it('selects the whole day on its side at the second click, and everything at the third', () => {
    const text = '2025. 10. 03. - 2025. 10. 31.';
    expect(selected(text, '10', 1, 1)).toBe('2025. 10. 03.');
    expect(selected(text, '31', 1, 1)).toBe('2025. 10. 31.');
    expect(selected(text, '31', 2, 1)).toBe(text);
    expect(clickSelection(text, null, 0)).toEqual({ start: 0, end: text.length });
  });

  it('selects a lone day typed so far, and all of a text with no digits', () => {
    expect(selected('2025-10-03', '10', 1)).toBe('2025-10-03');
    expect(selected('abc', 'b', 0)).toBe('abc');
  });
});

describe('a range typed or pasted', () => {
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

  it("reads the formats' days, ISO's days, and two cells pasted side by side", () => {
    const expected = { fromDate: day(2024, 1, 5), toDate: day(2024, 3, 31) };
    expect(parseRangeText('01/05/2024 - 03/31/2024', 'MM/DD/YYYY')).toEqual(expected);
    expect(parseRangeText('2024-01-05 - 2024-03-31', 'MM/DD/YYYY')).toEqual(expected);
    expect(parseRangeText('01/05/2024\t03/31/2024\n', 'MM/DD/YYYY')).toEqual(expected);
    expect(parseRangeText('2024-01-05\t2024-03-31', 'DD.MM.YYYY')).toEqual(expected);
  });

  it('puts the later day last', () => {
    expect(parseRangeText('2024-03-31 - 2024-01-05', 'MM/DD/YYYY')).toEqual({
      fromDate: day(2024, 1, 5),
      toDate: day(2024, 3, 31),
    });
  });

  it("is no range for one day, three, or text that isn't a day", () => {
    expect(parseRangeText('01/05/2024', 'MM/DD/YYYY')).toBeUndefined();
    expect(parseRangeText('01/05/2024\t02/05/2024\t03/05/2024', 'MM/DD/YYYY')).toBeUndefined();
    expect(parseRangeText('01/05/2024 - soon', 'MM/DD/YYYY')).toBeUndefined();
  });
});
