// A saved choice of language, formats and time zone, read back. It's a module of its own,
// which the edition loads only where a choice was saved, so English's first load doesn't carry it.
import { appLanguages, ENGLISH, type LocaleChoice } from './locale.ts';

/** A saved choice, read back, or English where it isn't one: an unknown language, locale or time zone. */
export function parseLocaleChoice(saved: unknown): LocaleChoice {
  if (typeof saved !== 'object' || saved === null) return ENGLISH;
  const { language, formats, timeZone } = saved as Record<string, unknown>;
  if (typeof language !== 'string' || !appLanguages().includes(language)) return ENGLISH;
  const valid = (value: unknown, check: (value: string) => unknown): value is string | null => {
    if (value === null) return true;
    if (typeof value !== 'string') return false;
    try {
      check(value);
      return true;
    } catch {
      return false;
    }
  };
  return {
    language,
    formats: valid(formats, (tag) => Intl.getCanonicalLocales(tag)) ? formats : null,
    timeZone: valid(timeZone, (zone) => new Intl.DateTimeFormat('en', { timeZone: zone })) ? timeZone : null,
  };
}
