// @vitest-environment jsdom
// The Date Picker's today: "Use Current Date" and the Today / T-n buttons give days in the
// chosen time zone, or the browser's when it's Automatic, each as the picker carries a day: its
// start in UTC.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DatePickerInputWidgetProps } from './config.ts';
import DatePickerWidget from './widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const browserZone = process.env.TZ;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  await chooseLocale(ENGLISH);
});

afterAll(() => {
  if (browserZone === undefined) delete process.env.TZ;
  else process.env.TZ = browserZone;
});

type Outputs = DatePickerInputWidgetProps['outputs'];

/** Sets the browser's zone, the chosen one (null for Automatic) and the clock. */
async function at(browser: string, chosen: string | null, now: string) {
  process.env.TZ = browser;
  await chooseLocale({ ...ENGLISH, formats: 'en-GB', timeZone: chosen });
  vi.setSystemTime(new Date(now));
}

/**
 * Draws the Date Picker holding `date`, keeping the outputs it sends, and holding each one it
 * sends, as a dagboard does.
 */
function draw(date: Date | null, useCurrentDate: boolean) {
  const sent: Outputs[] = [];
  const render = (outputs: Outputs) =>
    root.render(
      <MantineProvider env="test">
        <MantineEmotionProvider>
          <DatePickerWidget
            label="Day"
            disabled={false}
            required={false}
            settings={{ 'Use Current Date': useCurrentDate, CSS: '' }}
            inputs={{}}
            outputs={outputs}
            onWidgetUpdate={(next) => {
              sent.push(next);
              render(next);
            }}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    );
  act(() => render({ '': date }));
  return sent;
}

const input = () => container.querySelector<HTMLInputElement>('input')!;
const utc = (day: string) => new Date(`${day}T00:00:00Z`);

// Near midnight UTC: in Tokyo it's already 2 November, and in New York it's still 1 November
const TOKYO_MORNING = '2026-11-01T23:30:00Z';
const NEW_YORK_EVENING = '2026-11-02T02:30:00Z';

describe('the Date Picker using the current date', () => {
  it("fills an empty picker with today in the browser's time zone", async () => {
    for (const [browser, now, today, shown] of [
      ['Asia/Tokyo', TOKYO_MORNING, '2026-11-02', '02/11/2026'],
      ['America/New_York', NEW_YORK_EVENING, '2026-11-01', '01/11/2026'],
      ['UTC', NEW_YORK_EVENING, '2026-11-02', '02/11/2026'],
    ] as const) {
      await at(browser, null, now);
      const sent = draw(null, true);
      expect(sent, browser).toEqual([{ '': utc(today) }]);
      expect(input().value, browser).toBe(shown);
    }
  });

  it("uses the day in the chosen time zone over the browser's", async () => {
    await at('America/New_York', 'Asia/Tokyo', TOKYO_MORNING);
    expect(draw(null, true)).toEqual([{ '': utc('2026-11-02') }]);
    act(() => root.unmount());
    root = createRoot(container);
    await at('Asia/Tokyo', 'America/New_York', NEW_YORK_EVENING);
    expect(draw(null, true)).toEqual([{ '': utc('2026-11-01') }]);
  });

  it('moves an earlier day, or an instant, to today, and leaves today as it is', async () => {
    await at('Asia/Tokyo', null, TOKYO_MORNING);
    expect(draw(utc('2026-10-30'), true)).toEqual([{ '': utc('2026-11-02') }]);
    expect(draw(new Date(TOKYO_MORNING), true)).toEqual([{ '': utc('2026-11-02') }]);
    expect(draw(utc('2026-11-02'), true)).toEqual([]);
  });

  it('moves to the next day when it starts', async () => {
    await at('Asia/Tokyo', null, '2026-11-02T14:59:30Z');
    const sent = draw(utc('2026-11-02'), true);
    expect(sent).toEqual([]);
    act(() => vi.advanceTimersByTime(31_000));
    expect(sent).toEqual([{ '': utc('2026-11-03') }]);
    expect(input().value).toBe('03/11/2026');
  });

  it("leaves the picker alone when it doesn't use the current date", async () => {
    await at('Asia/Tokyo', null, TOKYO_MORNING);
    expect(draw(null, false)).toEqual([]);
  });
});

describe("the Date Picker's Today and T-n buttons", () => {
  /** Opens the calendar and clicks the button named `name`. */
  function click(name: string) {
    act(() => input().focus());
    const button = [...document.body.querySelectorAll('button')].find((b) => b.textContent === name);
    expect(button, name).toBeDefined();
    act(() => button!.click());
  }

  it('pick days in the time zone', async () => {
    for (const [browser, chosen, now, today, yesterday] of [
      ['Asia/Tokyo', null, TOKYO_MORNING, '2026-11-02', '2026-11-01'],
      ['America/New_York', null, NEW_YORK_EVENING, '2026-11-01', '2026-10-31'],
      ['UTC', 'Asia/Kolkata', '2026-11-01T19:00:00Z', '2026-11-02', '2026-11-01'],
    ] as const) {
      await at(browser, chosen, now);
      const sent = draw(null, false);
      click('Today');
      click('T-1');
      expect(sent, browser).toEqual([{ '': utc(today) }, { '': utc(yesterday) }]);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });
});
