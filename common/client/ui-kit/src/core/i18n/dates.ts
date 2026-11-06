// The date pickers' calendar and text in the chosen language and formats: the calendar's
// month and weekday names in the language, as dayjs' locale, which the edition loads with the
// language's catalog; its weeks from the formats' first day; and the field's day in the formats'
// order, such as 10/03/2025 in US formats and 03.10.2025 in German ones.
import {
  formatLocale,
  PSEUDO_LOCALE,
} from '@microquant/model/core/i18n/locale';
import { firstDayOfWeek } from '@microquant/model/core/i18n/week';
import type { DatesProviderSettings } from '@mantine/dates';

import { useLocaleChoice } from './useT.ts';

// The formats' first day of the week, which the Date Range's week buttons take too
export { firstDayOfWeek };

/** The languages whose dayjs locale the edition loads with their catalog. */
const DAYJS_LANGUAGES = ['de', 'es', 'fr', 'it', 'pt'] as const;

/** dayjs' locale for `language`, the app's, or English for one it has none for. */
export function pickerLocale(language: string): string {
  if (language === PSEUDO_LOCALE) return 'en';
  const base = language.split('-')[0]!;
  return (DAYJS_LANGUAGES as readonly string[]).includes(base) ? base : 'en';
}

/** The settings of a Mantine DatesProvider in the chosen language and formats. */
export function useDatesSettings(): DatesProviderSettings {
  const choice = useLocaleChoice();
  return { locale: pickerLocale(choice.language), firstDayOfWeek: firstDayOfWeek(formatLocale(choice)) };
}

/**
 * The day in the chosen formats' order, as moment writes and reads it: MM/DD/YYYY in US formats,
 * DD.MM.YYYY in German, YYYY-MM-DD in Swedish.
 */
export function dayFormat(locale = formatLocale()): string {
  const parts = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'UTC',
    numberingSystem: 'latn',
  }).formatToParts(Date.UTC(2025, 9, 3));
  return parts
    .map(({ type, value }) => {
      if (type === 'day') return 'DD';
      if (type === 'month') return 'MM';
      if (type === 'year') return 'YYYY';
      // Literal text, which moment leaves as it is in brackets, without the marks of direction
      const literal = value.replace(/[‎‏؜]/g, '');
      return /^[\s./,-]*$/.test(literal) ? literal : `[${literal}]`;
    })
    .join('');
}

/** A time of day in the chosen formats' clock, as moment writes it: hh:mm:ss A, or HH:mm:ss. */
export function timeFormat(locale = formatLocale()): string {
  const { hourCycle } = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions();
  return hourCycle === 'h11' || hourCycle === 'h12' ? 'hh:mm:ss A' : 'HH:mm:ss';
}

/**
 * `input`, a range of days as it's being typed, completed as the field completes it: the formats'
 * separator once a day's or a month's digits are typed, " - " once the first day is, and cut at the
 * second day's end. 03 gives 03/ in British formats and 03. in German ones.
 */
export function completeRangeTyping(input: string, format = dayFormat()): string {
  // The range's parts: runs of digits, and the text between them
  const parts = `${format} - ${format}`
    .split(/(YYYY|MM|DD|\[[^\]]*\])/)
    .filter((part) => part !== '')
    .map((part): { digits: number } | { text: string } =>
      /^(YYYY|MM|DD)$/.test(part)
        ? { digits: part.length }
        : { text: part.replace(/^\[(.*)\]$/, '$1') }
    );
  const pattern = (until: number) =>
    parts
      .slice(0, until)
      .map((part) => ('digits' in part ? `\\d{${part.digits}}` : part.text.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')))
      .join('');
  const whole = parts.reduce((length, part) => length + ('digits' in part ? part.digits : part.text.length), 0);
  if (new RegExp(`^${pattern(parts.length)}`).test(input)) return input.slice(0, whole);
  for (let at = 1; at < parts.length; at++) {
    const next = parts[at]!;
    if ('digits' in parts[at - 1]! && 'text' in next && new RegExp(`^${pattern(at)}$`).test(input)) {
      return input + next.text;
    }
  }
  return input;
}
