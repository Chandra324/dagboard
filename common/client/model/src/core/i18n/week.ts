// The first day of the week in the chosen formats, which the date pickers' calendars and
// the Date Range's week buttons start weeks on.
import { formatLocale } from './locale.ts';

// The regions whose weeks start on Sunday, for a browser without Intl.Locale's week info: CLDR's
const SUNDAY_FIRST = new Set([
  'AG', 'AS', 'BR', 'BS', 'BT', 'BW', 'BZ', 'CA', 'CO', 'DM', 'DO', 'ET', 'GT', 'GU', 'HK', 'HN',
  'ID', 'IL', 'IN', 'JM', 'JP', 'KE', 'KH', 'KR', 'LA', 'MH', 'MM', 'MO', 'MT', 'MX', 'MZ', 'NI',
  'NP', 'PA', 'PE', 'PH', 'PK', 'PR', 'PT', 'PY', 'SA', 'SG', 'SV', 'TH', 'TT', 'TW', 'UM', 'US',
  'VE', 'VI', 'WS', 'YE', 'ZA', 'ZW',
]);

type WeekInfo = { firstDay: number };
type WithWeekInfo = Intl.Locale & { getWeekInfo?: () => WeekInfo; weekInfo?: WeekInfo };

/**
 * The first day of the week in the chosen formats' locale, 0 for Sunday to 6 for Saturday: Intl's,
 * where the browser has it, else Sunday for the regions that start on it, such as the US, and Monday.
 */
export function firstDayOfWeek(locale = formatLocale()): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  try {
    const tag = new Intl.Locale(locale).maximize() as WithWeekInfo;
    const info = tag.getWeekInfo?.() ?? tag.weekInfo;
    if (info !== undefined) return (info.firstDay % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
    return SUNDAY_FIRST.has(tag.region ?? '') ? 0 : 1;
  } catch {
    return 1;
  }
}
