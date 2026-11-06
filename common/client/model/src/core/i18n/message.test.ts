import { describe, expect, it } from 'vitest';
import { formatMessage, parseMessage, type MessageValues } from './message.ts';

const US = new Intl.NumberFormat('en-US');
const US_DATES = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const format = (message: string, values: MessageValues = {}, language = 'en', numbers = US) => formatMessage(message, values, language, numbers, US_DATES);

describe('formatMessage', () => {
  it('fills placeholders, and leaves one without a value as written', () => {
    expect(format('Open {name} in { place }', { name: 'Prices' })).toBe('Open Prices in {place}');
  });

  it('picks the plural form from the language, with # as the count in the formats', () => {
    const message = '{count, plural, =0 {No bricks} one {# brick} other {# bricks}}';
    expect(format(message, { count: 0 })).toBe('No bricks');
    expect(format(message, { count: 1 })).toBe('1 brick');
    expect(format(message, { count: 1234 })).toBe('1,234 bricks');
    expect(format(message, { count: 1234 }, 'en', new Intl.NumberFormat('de-DE'))).toBe('1.234 bricks');
    // Polish has a "few" form, which falls back to "other" where a message hasn't one
    expect(format('{n, plural, one {#} few {# few} other {# other}}', { n: 3 }, 'pl')).toBe('3 few');
    expect(format('{n, plural, one {#} other {# other}}', { n: 3 }, 'pl')).toBe('3 other');
  });

  it('takes an offset, ordinals and selects, nested too', () => {
    expect(format('{n, plural, offset:1 =0 {nobody} =1 {you} one {you and # other} other {you and # others}}', { n: 3 })).toBe('you and 2 others');
    expect(format('{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}', { n: 22 })).toBe('22nd');
    expect(format('{kind, select, chart {A chart} other {A widget}}', { kind: 'chart' })).toBe('A chart');
    expect(format('{kind, select, chart {A chart} other {A widget}}', { kind: 'table' })).toBe('A widget');
    expect(format('{n, plural, one {{kind, select, chart {# chart} other {# widget}}} other {# items}}', { n: 1, kind: 'chart' })).toBe('# chart');
  });

  it('formats number and date values in the formats', () => {
    expect(format('{x} rows', { x: 12345.5 })).toBe('12,345.5 rows');
    expect(format('Saved {when}', { when: new Date(Date.UTC(2026, 9, 28, 23, 30)) })).toBe('Saved Oct 28, 2026');
  });

  it('takes quoted text literally', () => {
    expect(format("Don't use '{braces}' here")).toBe("Don't use {braces} here");
    expect(format("It''s '{'{n}'}'", { n: 1 })).toBe("It's {1}");
    expect(format("{n, plural, other {# is '#'}}", { n: 2 })).toBe('2 is #');
  });

  it('changes only its own text with `literal`', () => {
    expect(formatMessage('Hi {name}', { name: 'ann' }, 'en', US, US_DATES, (text) => text.toUpperCase())).toBe('HI ann');
  });
});

describe('parseMessage', () => {
  it("refuses what isn't valid", () => {
    for (const message of ['{', '}', '{}', 'a } b', '{n, plural, one {#}}', '{n, number, money}', '{n, select, a {x}', '{n, plural, offset:x other {#}}']) {
      expect(() => parseMessage(message), message).toThrow(SyntaxError);
    }
  });
});
