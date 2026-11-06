// A run's times, as the run indicator, the run panel and the Inspect panel say them, follow the
// chosen formats, as dates and numbers do.
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, describe, expect, it } from 'vitest';

import { describeNodeState } from './InspectPanel.tsx';
import { formatElapsed } from './run-utils.ts';

const GERMAN_FORMATS = { language: 'en', formats: 'de-DE', timeZone: null };

describe("a run's times", () => {
  afterEach(() => chooseLocale(ENGLISH));

  it('are in English formats by default', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(describeNodeState('done', 1500)).toBe('Done in 1.5s');
    expect(describeNodeState('failed', 400)).toBe('Failed in 0.4s');
    expect(formatElapsed(7_000)).toBe('7s');
    expect(formatElapsed(65_000)).toBe('1m 05s');
    expect(describeNodeState('done', 65_000)).toBe('Done in 1m 05s');
  });

  it("follow the chosen formats' decimal separator and units", async () => {
    await chooseLocale(GERMAN_FORMATS);
    const done = describeNodeState('done', 1500);
    expect(done).toMatch(/^Done in 1,5\s?\S+$/);
    expect(done).not.toBe('Done in 1.5s');
    expect(formatElapsed(7_000)).toMatch(/^7\s?\S+$/);
    expect(formatElapsed(7_000)).not.toBe('7s');
    const minute = formatElapsed(65_000);
    expect(minute).toMatch(/^1\s?\S+ 05\s?\S+$/);
    expect(minute).not.toBe('1m 05s');
  });

  it("keep the timer's width from a minute on", async () => {
    for (const formats of ['en-US', 'de-DE', 'fr-FR']) {
      await chooseLocale({ ...ENGLISH, formats });
      const widths = [60_000, 65_000, 119_000, 125_000].map((ms) => formatElapsed(ms).length);
      expect(new Set(widths).size, formats).toBe(1);
    }
  });
});
