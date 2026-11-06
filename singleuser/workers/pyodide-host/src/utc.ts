// Bricks see UTC, as on the servers, whatever the user's zone. No browser API sets a
// worker's time zone, and Pyodide's C library reads local time from JavaScript's Date: Emscripten's
// tzset, localtime and mktime call its local getters, its multi-argument constructor and
// getTimezoneOffset. So, before Python starts, the worker replaces its own Date with one whose
// local time is UTC, and Python's time module and datetime.now() give UTC. A worker's Date is its
// own, so the window's dates keep the user's zone. Python names the zone UTC-0000, where CPython
// names it UTC.

/** A global scope whose Date can be replaced: the worker's own. */
export interface DateScope {
  Date: DateConstructor;
}

/**
 * A Date whose local time is UTC: its local getters and setters are the UTC ones, its constructor
 * reads a year, a month and the rest as UTC, and its time zone offset is 0. Its static methods
 * are Base's.
 */
export function utcDate(Base: DateConstructor): DateConstructor {
  class UtcDate extends Base {
    constructor(...args: [] | [string | number | Date] | number[]) {
      if (args.length > 1) {
        const [year, month, ...rest] = args as number[];
        super(Base.UTC(year!, month!, ...rest));
      } else if (args.length === 1) {
        super(args[0] as string | number | Date);
      } else {
        super();
      }
    }

    getTimezoneOffset(): number {
      return 0;
    }
  }
  const proto = UtcDate.prototype as unknown as Record<string, unknown>;
  const base = Base.prototype as unknown as Record<string, unknown>;
  for (const name of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']) {
    proto[`get${name}`] = base[`getUTC${name}`];
    if (name !== 'Day') {
      proto[`set${name}`] = base[`setUTC${name}`];
    }
  }
  return UtcDate as DateConstructor;
}

/** Replaces `scope`'s Date with a UTC one, once. Returns a function that puts the original back. */
export function useUtcDate(scope: DateScope = globalThis): () => void {
  const original = scope.Date;
  if (UTC_DATES.has(original)) {
    return () => {};
  }
  const utc = utcDate(original);
  UTC_DATES.add(utc);
  scope.Date = utc;
  return () => {
    scope.Date = original;
  };
}

const UTC_DATES = new WeakSet<DateConstructor>();
