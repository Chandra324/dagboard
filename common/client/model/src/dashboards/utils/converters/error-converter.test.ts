import { describe, expect, it } from 'vitest';

import { isInputError, shortErrorMessage } from './error-converter.ts';

// As bridge-core words a brick's error: its class, its text, and where it raised it
const tooShort = {
  code: 'COMPUTATION_ERROR',
  msg:
    'ValueError: seasonal_decomposition: the window from 1985-11-01 to 1987-06-01 has 20 values; it needs two periods, 24, ' +
    'or more. Select a longer range. (line 49 in microquant/examples/stats.seasonal_decomposition)',
  details: { stacktrace: 'Traceback (most recent call last): ...' },
};

describe('shortErrorMessage', () => {
  it("keeps a ValueError's text alone, without its class or where the brick raised it", () => {
    expect(isInputError(tooShort)).toBe(true);
    expect(shortErrorMessage(tooShort)).toBe(
      'seasonal_decomposition: the window from 1985-11-01 to 1987-06-01 has 20 values; it needs two periods, 24, or more. ' +
        'Select a longer range.'
    );
  });

  it('keeps any other message as it is', () => {
    const keyError = {
      code: 'COMPUTATION_ERROR',
      msg: "KeyError: 'price' (line 3 in examples/x)",
    };
    expect(isInputError(keyError)).toBe(false);
    expect(shortErrorMessage(keyError)).toBe(keyError.msg);
    expect(shortErrorMessage({ code: 'MISSING_NODE', msg: 'boom' })).toBe(
      'boom'
    );
  });
});
