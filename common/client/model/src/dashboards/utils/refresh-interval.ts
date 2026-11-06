import { t } from '../../core/i18n/locale.ts';

// A refresh interval, the dagboard's or a Logic Brick's, is typed in seconds and runs with
// setInterval, whose delay browsers take as a 32-bit signed number of milliseconds. Past
// 2147483647 ms, about 24.8 days, it wraps and fires every few milliseconds, and a brick's no
// longer fits the int32 refresh_milliseconds it's saved in. So an interval is at most 24 days.
const MAX_REFRESH_DAYS = 24;
export const MAX_REFRESH_SECONDS = MAX_REFRESH_DAYS * 24 * 60 * 60;

/**
 * The refresh interval of `seconds` in milliseconds, for setInterval or the saved DAG: 0 for no
 * refresh, and at most MAX_REFRESH_DAYS' for a longer one, as a dagboard saved before may hold.
 */
export function refreshMilliseconds(seconds: unknown): number {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return 0;
  }
  return Math.round(Math.min(seconds, MAX_REFRESH_SECONDS) * 1000);
}

/** Why a refresh interval field refuses `seconds`, or undefined for 0, none or one that works. */
export function refreshIntervalError(seconds: unknown): string | undefined {
  if (typeof seconds !== 'number' || Number.isNaN(seconds)) return undefined;
  if (seconds < 0 || seconds > MAX_REFRESH_SECONDS) {
    return t('Use 0 for no refresh, or at most {days} days ({seconds} seconds).', {
      days: MAX_REFRESH_DAYS,
      seconds: MAX_REFRESH_SECONDS,
    });
  }
  return undefined;
}
