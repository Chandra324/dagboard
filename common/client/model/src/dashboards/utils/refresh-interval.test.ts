import { describe, expect, test } from 'vitest';

import {
  MAX_REFRESH_SECONDS,
  refreshIntervalError,
  refreshMilliseconds,
} from './refresh-interval.ts';

// setInterval's delay is a 32-bit signed number of ms, and so is the saved refresh_milliseconds
const MAX_INT32 = 2147483647;

describe('refreshMilliseconds', () => {
  test('is 0 for no refresh', () => {
    for (const seconds of [0, -5, undefined, null, NaN, '60']) {
      expect(refreshMilliseconds(seconds)).toBe(0);
    }
  });

  test('is the interval in milliseconds', () => {
    expect(refreshMilliseconds(60)).toBe(60000);
    expect(refreshMilliseconds(MAX_REFRESH_SECONDS)).toBe(
      MAX_REFRESH_SECONDS * 1000
    );
  });

  test('keeps a longer interval, as a dagboard saved before may hold, to the most that works', () => {
    for (const seconds of [2147484, 3000000, MAX_INT32]) {
      const ms = refreshMilliseconds(seconds);
      expect(ms).toBe(MAX_REFRESH_SECONDS * 1000);
      expect(ms).toBeLessThanOrEqual(MAX_INT32);
    }
  });
});

describe('refreshIntervalError', () => {
  test('takes 0, nothing, and an interval of up to 24 days', () => {
    for (const seconds of [0, 1, 3600, MAX_REFRESH_SECONDS, undefined, null, '']) {
      expect(refreshIntervalError(seconds)).toBeUndefined();
    }
  });

  test('refuses a negative interval, or one over 24 days, naming the limit', () => {
    for (const seconds of [-1, MAX_REFRESH_SECONDS + 1, 2147484, MAX_INT32]) {
      expect(refreshIntervalError(seconds)).toBe(
        'Use 0 for no refresh, or at most 24 days (2,073,600 seconds).'
      );
    }
  });
});
