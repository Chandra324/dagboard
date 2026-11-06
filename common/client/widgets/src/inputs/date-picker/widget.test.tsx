// @vitest-environment jsdom
// The Date Picker carries a day as that day's start in UTC, so a brick gets the same day in any
// time zone, the browser's or the chosen one.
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
  vi.restoreAllMocks();
  await chooseLocale(ENGLISH);
});

afterAll(() => {
  if (browserZone === undefined) delete process.env.TZ;
  else process.env.TZ = browserZone;
});

type Outputs = DatePickerInputWidgetProps['outputs'];

/** Draws the Date Picker holding `date`, keeping the outputs it sends. */
function draw(date: Date | null, sent: Outputs[] = []) {
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <DatePickerWidget
            label="Day"
            disabled={false}
            required={false}
            settings={{ 'Use Current Date': false, CSS: '' }}
            inputs={{}}
            outputs={{ '': date }}
            onWidgetUpdate={(outputs) => sent.push(outputs)}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return sent;
}

const input = () => container.querySelector<HTMLInputElement>('input')!;

/** Types `text` in the input, as a person replaces what it holds, then presses `key`. */
function type(text: string, key = 'Enter') {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setValue.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => {
    input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

// East of UTC, west of it, and UTC, each as the browser's zone, with the chosen zone Automatic or
// set to one on the other side of UTC
const ZONES: [browser: string, chosen: string | null][] = [
  ['Asia/Tokyo', null],
  ['Europe/Berlin', null],
  ['Asia/Kolkata', null],
  ['America/New_York', null],
  ['UTC', null],
  ['Asia/Tokyo', 'Pacific/Honolulu'],
  ['America/New_York', 'Asia/Tokyo'],
];

describe('the Date Picker', () => {
  it('sends a typed date as that day, and shows it as that day, in any time zone', async () => {
    for (const [browser, chosen] of ZONES) {
      process.env.TZ = browser;
      await chooseLocale({ ...ENGLISH, formats: 'en-GB', timeZone: chosen });
      for (const key of ['Enter', 'Tab']) {
        const sent = draw(null);
        type('15/03/2026', key);
        expect(sent, `${browser} ${chosen} ${key}`).toEqual([{ '': new Date('2026-03-15T00:00:00Z') }]);
        draw(sent[0]![''], sent);
        expect(input().value, `${browser} ${chosen} ${key}`).toBe('15/03/2026');
      }
    }
  });

  it("doesn't send text that isn't a date, and shows the day it holds again", async () => {
    process.env.TZ = 'Asia/Tokyo';
    await chooseLocale({ ...ENGLISH, formats: 'en-GB' });
    const held = new Date('2026-03-15T00:00:00Z');
    for (const text of ['abc', '32/01/2026']) {
      const sent = draw(held);
      type(text);
      expect(sent, text).toEqual([]);
      expect(input().value, text).toBe('15/03/2026');
    }
  });

  it('clears the day when the text is emptied', () => {
    const sent = draw(new Date('2026-03-15T00:00:00Z'));
    type('');
    expect(sent).toEqual([{ '': null }]);
  });
});
