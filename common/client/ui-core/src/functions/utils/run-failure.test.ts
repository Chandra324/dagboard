import { Code, errorResponse } from '@microquant/api-core';
import { describe, expect, it } from 'vitest';

import { errorLine, runFailedMessage } from './run-failure.ts';

const failed = (message: string) =>
  errorResponse({ code: Code.INTERNAL, message, details: [] });

describe('runFailedMessage', () => {
  it("says the runtime's reason for a rejected run", async () => {
    const reason = "'NoneType' object cannot be interpreted as an integer";
    expect(await runFailedMessage(failed(reason), 105)).toBe(
      `Code execution failed (105ms): ${reason}`
    );
  });

  it("says an error's own message", async () => {
    expect(await runFailedMessage(new Error('Failed to fetch'), 7)).toBe(
      'Code execution failed (7ms): Failed to fetch'
    );
  });

  it('says only that it failed when there is no reason', async () => {
    expect(await runFailedMessage(failed(''), 3)).toBe(
      'Code execution failed (3ms).'
    );
    expect(await runFailedMessage(undefined, 3)).toBe(
      'Code execution failed (3ms).'
    );
  });
});

describe('errorLine', () => {
  it('reads the line a brick raised on', () => {
    expect(errorLine('3')).toBe(3);
  });

  it('is none where no line of the brick ran, or the detail is no line number', () => {
    for (const detail of [undefined, '0', '', '-1', '2.5', 'abc']) {
      expect(errorLine(detail), String(detail)).toBeUndefined();
    }
  });
});
