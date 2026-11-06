import moment from 'moment';

import { dateTimeFormat, keepsEnglishFormats, localeChoice, localeTimeZone } from '../i18n/locale.ts';
import { firstDayOfWeek } from '../i18n/week.ts';

// const TIMESTAMP_FORMAT = 'YYYY-MM-DD[T]HH:mm:ss.SSSSSSSSSZ';
export const DT_ISO_8601_PARTIAL = 'YYYY-MM-DD[T]HH:mm:ss';

function formatIsoWithTrimmedMillis(dt: moment.Moment): string {
  const base = dt.format(DT_ISO_8601_PARTIAL);
  const millis = dt.milliseconds();

  if (millis === 0) return `${base}Z`;

  // Convert milliseconds to trimmed decimal (e.g., 120 → ".12", 100 → ".1")
  const msStr = (millis / 1000).toFixed(3).slice(1).replace(/0+$/, '');
  return `${base}${msStr}Z`;
}

export function numberToTimestamp(numMs: number): string {
  const dt = moment.utc(numMs);
  return formatIsoWithTrimmedMillis(dt);
}

const daysInMonth = (year: number, month: number) =>
  month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;

// The number in text's digits from `from` up to `to`, or -1 where one isn't a digit
function digitsAt(text: string, from: number, to: number): number {
  let value = 0;
  for (let i = from; i < to; i++) {
    const digit = text.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) {
      return -1;
    }
    value = value * 10 + digit;
  }
  return value;
}

/**
 * RFC 3339 as protojson writes a Timestamp, `2020-01-02T03:04:05Z`, with up to nine digits of a
 * second, or at an offset such as `+05:30`, as milliseconds since the epoch; NaN for anything else.
 * The digits past the milliseconds are dropped, as moment drops them.
 */
function rfc3339Millis(text: string): number {
  const n = text.length;
  if (
    n < 20 ||
    text.charCodeAt(4) !== 45 || // -
    text.charCodeAt(7) !== 45 ||
    text.charCodeAt(10) !== 84 || // T
    text.charCodeAt(13) !== 58 || // :
    text.charCodeAt(16) !== 58
  ) {
    return NaN;
  }
  const year = digitsAt(text, 0, 4);
  const month = digitsAt(text, 5, 7);
  const day = digitsAt(text, 8, 10);
  const hour = digitsAt(text, 11, 13);
  const minute = digitsAt(text, 14, 16);
  const second = digitsAt(text, 17, 19);
  let at = 19;
  let millis = 0;
  if (text.charCodeAt(at) === 46) {
    // .
    const fraction = ++at;
    while (at < n && at - fraction < 10 && text.charCodeAt(at) >= 48 && text.charCodeAt(at) <= 57) {
      at++;
    }
    const digits = at - fraction;
    if (digits === 0 || digits > 9) {
      return NaN;
    }
    millis = digitsAt(text, fraction, fraction + Math.min(digits, 3)) * (digits >= 3 ? 1 : digits === 2 ? 10 : 100);
  }
  let offset = 0;
  if (at === n - 1 && text.charCodeAt(at) === 90) {
    // Z
  } else if (at === n - 6 && (text.charCodeAt(at) === 43 || text.charCodeAt(at) === 45) && text.charCodeAt(at + 3) === 58) {
    // +hh:mm or -hh:mm
    const offsetHours = digitsAt(text, at + 1, at + 3);
    const offsetMinutes = digitsAt(text, at + 4, at + 6);
    if (offsetHours < 0 || offsetHours > 23 || offsetMinutes < 0 || offsetMinutes > 59) {
      return NaN;
    }
    offset = (text.charCodeAt(at) === 45 ? -1 : 1) * (offsetHours * 60 + offsetMinutes) * 60_000;
  } else {
    return NaN;
  }
  // Date.UTC takes years below 100 as 19xx, and moment has its own view of what's out of range
  if (
    year < 100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return NaN;
  }
  return Date.UTC(year, month - 1, day, hour, minute, second, millis) - offset;
}

/**
 * A wire timestamp's milliseconds since the epoch, as moment.utc reads it. A table's times are a
 * million of them, which moment's parser took 8 s for on the page's main thread, so
 * protojson's form is read by hand, and anything else by moment, which reads a time without an
 * offset in UTC.
 */
export function timestampToNumber(timestamp: string): number {
  const millis = rfc3339Millis(timestamp);
  return Number.isNaN(millis) ? moment.utc(timestamp).valueOf() : millis;
}

/**
 * The ranges the Date Range's buttons pick, in the chosen time zone. Weeks start on `firstDay`, 0
 * for Sunday to 6 for Saturday: the chosen formats' first day, as the calendar's weeks do.
 */
export function getCommonDateRanges(firstDay: number = firstDayOfWeek()) {
  // Today's wall clock in the chosen time zone, in a UTC moment's fields: a UTC moment has no
  // clock change, so a day the browser skips an hour on is still whole
  const now = () => moment.utc(wallTime(new Date()));
  const range = (from: moment.Moment, to: moment.Moment) => ({
    fromDate: fromWallTime(from.valueOf()),
    toDate: fromWallTime(to.valueOf()),
  });
  // moment's startOf('week') takes its locale's first day, which is Sunday in the only one loaded
  const startOfWeek = (at: moment.Moment) =>
    at.clone().startOf('day').subtract((at.day() - firstDay + 7) % 7, 'days');
  const endOfWeek = (at: moment.Moment) => startOfWeek(at).add(6, 'days').endOf('day');
  const lastWeek = now().subtract(1, 'weeks');
  return {
    lastWeek: range(startOfWeek(lastWeek), endOfWeek(lastWeek)),
    lastMonth: range(now().subtract(1, 'months').startOf('month'), now().subtract(1, 'months').endOf('month')),
    WTD: range(startOfWeek(now()), now()),
    MTD: range(now().startOf('month'), now()),
    YTD: range(now().startOf('year'), now()),
  };
}

/**
 * The days the date inputs offer, from the start of today: in UTC, or `inLocal` in the chosen time
 * zone, or in `timeZone`.
 */
export function getCommonDates(inLocal?: boolean, timeZone = localeTimeZone()) {
  const startOfDay = moment.utc(inLocal ? wallTime(new Date(), timeZone) : undefined).startOf('day');
  const day = (at: moment.Moment) => (inLocal ? fromWallTime(at.valueOf(), timeZone) : at.toDate());
  const today = day(startOfDay);
  const daysAgo1 = day(startOfDay.clone().subtract(1, 'days'));
  const weeksAgo1 = day(startOfDay.clone().subtract(1, 'weeks'));
  const weeksAgo2 = day(startOfDay.clone().subtract(2, 'weeks'));
  const monthsAgo1 = day(startOfDay.clone().subtract(1, 'months'));
  const monthsAgo12 = day(startOfDay.clone().subtract(12, 'months'));

  return {
    today,
    daysAgo1,
    weeksAgo1,
    weeksAgo2,
    monthsAgo1,
    monthsAgo12,
  };
}

/**
 * `date` as text in UTC. `inLanguage`: its names of months and weekdays in the chosen language,
 * for text that's only shown, rather than read back.
 */
export function dateToUtcText(
  date: Date | null | undefined,
  format: string,
  inLanguage = false
): string {
  if (date == null || date == undefined) {
    return '';
  }
  const utc = moment(date).utc();
  return (inLanguage ? utc.locale(namesLocale()) : utc).format(format);
}

/**
 * `date` as text in the chosen time zone, or in `timeZone`. `inLanguage`: its names of months and
 * weekdays in the chosen language, for text that's only shown, rather than read back.
 */
export function dateToLocalText(
  date: Date | null | undefined,
  format: string,
  timeZone = localeTimeZone(),
  inLanguage = false
): string {
  if (date == null || date == undefined) {
    return '';
  }
  const local = localMoment(date, timeZone);
  return (inLanguage ? local.locale(namesLocale()) : local).format(format);
}

// The moment locales of the languages whose names of months and weekdays have been defined
const namedLanguages = new Map<string, string>();

/**
 * The moment locale that names months and weekdays in the chosen language, such as `Oktober` and
 * `Montag` for a format's `MMMM` and `dddd` in German, as the charts' axes and the date pickers
 * name them; English's for English. moment has names only for the locales it loads, so the names
 * are Intl's, in the Gregorian calendar, defined once for each language, and moment's own locale,
 * which parses and writes the dates the bricks read, stays English.
 */
export function namesLocale(): string {
  const { language } = localeChoice();
  if (language == 'en' || language.startsWith('en-')) return 'en';
  let name = namedLanguages.get(language);
  if (name === undefined) {
    name = `names-${language.toLowerCase()}`;
    const tag = `${language}-u-ca-gregory`;
    const names = (options: Intl.DateTimeFormatOptions, dates: number[]) =>
      dates.map(
        (date) =>
          new Intl.DateTimeFormat(tag, { ...options, timeZone: 'UTC' })
            .formatToParts(date)
            .find((part) => part.type == Object.keys(options).find((key) => key != 'day'))!.value
      );
    const months = Array.from({ length: 12 }, (_, month) => Date.UTC(2026, month, 5));
    // 4 Jan 2026 is a Sunday, moment's first weekday
    const days = Array.from({ length: 7 }, (_, day) => Date.UTC(2026, 0, 4 + day));
    const own = moment.locale();
    moment.defineLocale(name, {
      parentLocale: 'en',
      // As a day names it, which some languages inflect: "5 октября"
      months: names({ day: 'numeric', month: 'long' }, months),
      monthsShort: names({ day: 'numeric', month: 'short' }, months),
      weekdays: names({ weekday: 'long' }, days),
      weekdaysShort: names({ weekday: 'short' }, days),
      weekdaysMin: names({ weekday: 'narrow' }, days),
    });
    // defineLocale makes the new locale moment's own as well
    moment.locale(own);
    namedLanguages.set(language, name);
  }
  return name;
}

// Local times: the times the app shows and takes in the chosen time zone, or the browser's
// where it's "Automatic". A time is still one instant, in UTC across the bridge; only how it's shown
// and read changes.

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

/** The minutes `timeZone`, or the browser's time zone, is ahead of UTC at `date`. */
export function zoneOffset(date: Date, timeZone = localeTimeZone()): number {
  if (timeZone === undefined) return -date.getTimezoneOffset();
  let format = zoneFormats.get(timeZone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    zoneFormats.set(timeZone, format);
  }
  const part: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(date)) part[type] = Number(value);
  const wall = Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!, part.second!);
  return Math.round((wall - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
}

// The offsets zoneTime found, by time zone and by quarter hour: a zone's offset changes only on a
// quarter hour, and a chart's times, thousands of them, share few
const QUARTER_HOUR = 15 * 60_000;
const zoneOffsets = new Map<string, Map<number, number>>();

function cachedOffset(time: number, timeZone: string): number {
  let offsets = zoneOffsets.get(timeZone);
  if (offsets === undefined || offsets.size > 100_000) zoneOffsets.set(timeZone, (offsets = new Map()));
  const quarter = Math.floor(time / QUARTER_HOUR);
  let offset = offsets.get(quarter);
  if (offset === undefined) offsets.set(quarter, (offset = zoneOffset(new Date(quarter * QUARTER_HOUR), timeZone)));
  return offset;
}

/**
 * `time`, in milliseconds, moved by the chosen time zone's offset, so that its fields in UTC are its
 * wall-clock time there, for a chart that draws times in UTC alone. Where the time zone is
 * "Automatic", `time` itself. fromZoneTime turns it back.
 */
export function zoneTime(time: number): number {
  const timeZone = localeTimeZone();
  return timeZone === undefined ? time : time + cachedOffset(time, timeZone) * 60_000;
}

/** The time, in milliseconds, that zoneTime moves to `wall`. */
export function fromZoneTime(wall: number): number {
  const timeZone = localeTimeZone();
  if (timeZone === undefined) return wall;
  const guess = wall - cachedOffset(wall, timeZone) * 60_000;
  return wall - cachedOffset(guess, timeZone) * 60_000;
}

/** The moment format of a table's time that has no format of its own, in English's formats. */
export const CELL_TIME_FORMAT = 'MMM DD YYYY, HH:mm:ss';

/**
 * A table's time as text: a datetime in the chosen time zone, or in UTC where the time zone
 * is "Automatic", as tables showed them before there was a choice; a date, which is a day, in UTC.
 * Without a `format`, it's `english` in English's formats, and otherwise the chosen formats'
 * digits, such as 05.10.2026, with the time of a datetime. A format's names of months and weekdays
 * are in the chosen language.
 */
export function cellTimeText(
  date: Date | null | undefined,
  format: string | undefined,
  type: string,
  english = CELL_TIME_FORMAT
): string {
  const local = type == 'datetime' && localeTimeZone() !== undefined;
  if (!format && !keepsEnglishFormats() && date != null && moment(date).isValid()) {
    return dateTimeFormat({
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...(type == 'datetime' && { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      timeZone: local ? localeTimeZone() : 'UTC',
    }).format(moment(date).toDate());
  }
  return local
    ? dateToLocalText(date, format || english, undefined, true)
    : dateToUtcText(date, format || english, true);
}

/** `date` as a moment in the chosen time zone, or in `timeZone`, to format or compare by day. */
export function localMoment(date: Date, timeZone = localeTimeZone()): moment.Moment {
  return timeZone === undefined ? moment(date) : moment(date).utcOffset(zoneOffset(date, timeZone));
}

/**
 * `date`'s wall-clock time in the chosen time zone, or `timeZone`, as milliseconds whose UTC fields
 * are that time: such as 02:30 on Mar 29 in Tokyo as 2026-03-29T02:30Z. A UTC Date has no clock
 * change, so it holds a time the browser's clock skips, which a local Date can't.
 * fromWallTime turns it back.
 */
export function wallTime(date: Date, timeZone = localeTimeZone()): number {
  return date.getTime() + zoneOffset(date, timeZone) * 60_000;
}

const HALF_DAY = 12 * 60 * 60_000;

/**
 * The instant whose wall-clock time in the chosen time zone, or `timeZone`, is `wall`'s UTC fields.
 * A time that happens twice there, when the clock goes back, is the first; a time the clock skips,
 * when it goes forward, is read with the offset before the change, so 02:30 is 03:30 after a jump
 * from 02:00 to 03:00, as JavaScript reads a skipped local time.
 */
export function fromWallTime(wall: number, timeZone = localeTimeZone()): Date {
  // The offsets half a day either side: a time zone changes its offset at most once in a day
  const before = wall - zoneOffset(new Date(wall - HALF_DAY), timeZone) * 60_000;
  const after = wall - zoneOffset(new Date(wall + HALF_DAY), timeZone) * 60_000;
  const holds = (time: number) => wallTime(new Date(time), timeZone) === wall;
  if (holds(before) && holds(after)) return new Date(Math.min(before, after));
  if (holds(after)) return new Date(after);
  return new Date(before);
}

/**
 * A Date whose own local fields are `date`'s wall-clock time in the chosen time zone, for pickers
 * and libraries that work in the browser's time; fromWallClock turns it back. `timeZone` instead of
 * the chosen one, for a picker that shows another. A time the browser's clock skips can't be
 * a local Date, so it moves an hour on: work with wallTime where that matters.
 */
export function wallClock(date: Date, timeZone = localeTimeZone()): Date {
  if (timeZone === undefined) return new Date(date.getTime());
  const wall = new Date(wallTime(date, timeZone));
  return new Date(
    wall.getUTCFullYear(),
    wall.getUTCMonth(),
    wall.getUTCDate(),
    wall.getUTCHours(),
    wall.getUTCMinutes(),
    wall.getUTCSeconds(),
    wall.getUTCMilliseconds()
  );
}

/** The instant whose wall-clock time in the chosen time zone, or `timeZone`, is `local`'s own local fields. */
export function fromWallClock(local: Date, timeZone = localeTimeZone()): Date {
  if (timeZone === undefined) return new Date(local.getTime());
  const wall = Date.UTC(
    local.getFullYear(),
    local.getMonth(),
    local.getDate(),
    local.getHours(),
    local.getMinutes(),
    local.getSeconds(),
    local.getMilliseconds()
  );
  return fromWallTime(wall, timeZone);
}

/** The day `date` falls on in the chosen time zone, as a date input carries a day: its start in UTC. */
export function utcDay(date: Date): Date {
  return moment.utc(wallTime(date)).startOf('day').toDate();
}

/**
 * The start, in the chosen time zone, of the day a date input carries as its start in UTC. Where
 * the clock skips midnight that day, the day starts at the time it jumps to.
 */
export function localDay(date: Date): Date {
  return fromWallTime(moment.utc(date).startOf('day').valueOf());
}

/** The day a day picker gives or shows, YYYY-MM-DD, as a date input carries it: its start in UTC. */
export function pickerDayToUtc(day: string): Date {
  return moment.utc(day, 'YYYY-MM-DD').toDate();
}

/** The day a date input carries as its start in UTC, as a day picker takes it: YYYY-MM-DD. */
export function utcToPickerDay(date: Date): string {
  return moment.utc(date).format('YYYY-MM-DD');
}

/** `text`, a time in `format` such as 'MM/DD/YYYY HH:mm', read in the chosen time zone, or `timeZone`. */
export function parseLocalText(text: string, format: string, timeZone = localeTimeZone()): Date {
  // Read in UTC, which has no clock change, so a time the browser's clock skips is still read
  const wall = moment.utc(text, format);
  return wall.isValid() ? fromWallTime(wall.valueOf(), timeZone) : wall.toDate();
}
