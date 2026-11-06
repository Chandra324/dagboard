// The worker's UTC Date, in a process in America/New_York: what Emscripten's tzset, localtime and
// mktime read from it is UTC's, and the Date it replaces keeps the zone.

import { describe, expect, it } from 'vitest';
import { useUtcDate, utcDate, type DateScope } from '../src/utc.ts';

process.env.TZ = 'America/New_York';
const UtcDate = utcDate(Date);

describe('utcDate', () => {
  it('reads and writes local time as UTC, with no offset, where Date has the zone', () => {
    const date = new UtcDate(2026, 6, 15, 9, 30, 15, 250);
    expect(date.toISOString()).toBe('2026-07-15T09:30:15.250Z');
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getDay(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()])
      .toEqual([2026, 6, 15, 3, 9, 30, 15, 250]);
    expect(date.getTimezoneOffset()).toBe(0);

    date.setHours(23, 59);
    date.setDate(1);
    date.setMonth(0);
    date.setFullYear(2025);
    date.setMinutes(1);
    date.setSeconds(2);
    date.setMilliseconds(3);
    expect(date.toISOString()).toBe('2025-01-01T23:01:02.003Z');

    expect(new Date(2026, 6, 15, 9, 30).toISOString()).toBe('2026-07-15T13:30:00.000Z');
    expect([new Date(2026, 0, 1).getTimezoneOffset(), new Date(2026, 6, 1).getTimezoneOffset()]).toEqual([300, 240]);
  });

  it('takes a time or a string as Date does, and keeps its static methods', () => {
    expect(new UtcDate(0).toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(new UtcDate('2026-07-15T09:30:00Z').getHours()).toBe(9);
    expect(new UtcDate(new Date(86_400_000)).getDate()).toBe(2);
    expect(Math.abs(new UtcDate().getTime() - Date.now())).toBeLessThan(1000);
    expect(UtcDate.UTC(2026, 0, 1)).toBe(Date.UTC(2026, 0, 1));
    expect(typeof UtcDate.now()).toBe('number');
    expect(new UtcDate(0)).toBeInstanceOf(Date);
  });

  it("gives Emscripten's tzset no offset and no daylight saving time", () => {
    // What tzset reads (pyodide.asm.mjs's _tzset_js)
    const year = new UtcDate().getFullYear();
    expect([new UtcDate(year, 0, 1).getTimezoneOffset(), new UtcDate(year, 6, 1).getTimezoneOffset()]).toEqual([0, 0]);
  });
});

describe('useUtcDate', () => {
  it("replaces the scope's Date once, and puts it back", () => {
    const scope: DateScope = { Date };
    const restore = useUtcDate(scope);
    expect(scope.Date).not.toBe(Date);
    expect(new scope.Date(2026, 0, 1).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    const utc = scope.Date;
    useUtcDate(scope)();
    expect(scope.Date).toBe(utc);
    restore();
    expect(scope.Date).toBe(Date);
  });
});
