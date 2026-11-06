// @vitest-environment jsdom
// The DateTime Picker in the chosen time zone: it shows a time on that zone's clock, and
// reads a time typed there, while what it sends is the one instant, in any time zone.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DateTimeInputWidgetProps } from './config.ts';
import DateTimePickerWidget from './widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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

type Outputs = DateTimeInputWidgetProps['outputs'];

/** Draws the DateTime Picker with `value`, keeping the outputs it sends. */
function draw(value: Date | null) {
  const sent: Outputs[] = [];
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <DateTimePickerWidget
            label="Departure"
            disabled={false}
            required={false}
            settings={{ CSS: '' }}
            inputs={{}}
            outputs={{ '': value }}
            onWidgetUpdate={(outputs) => sent.push(outputs)}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return sent;
}

const input = () => container.querySelector<HTMLInputElement>('input')!;

/** Types `text` in the input, as a person replaces what it holds, then presses Enter. */
function enter(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setValue.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => {
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
}

// 20:30 on Oct 28 in UTC, which is the next morning in Tokyo
const evening = new Date(Date.UTC(2026, 9, 28, 20, 30));

describe('the DateTime Picker', () => {
  it("shows a time on the chosen time zone's clock, on its day", async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    draw(evening);
    expect(input().value).toBe('10/29/2026 05:30:00 AM');
    await chooseLocale({ ...ENGLISH, timeZone: 'America/New_York' });
    draw(new Date(evening));
    expect(input().value).toBe('10/28/2026 04:30:00 PM');
  });

  it('reads a time typed in the chosen time zone, and sends it as the one instant', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    const sent = draw(null);
    enter('10/29/2026 05:30:00 AM');
    expect(sent).toEqual([{ '': evening }]);

    await chooseLocale({ ...ENGLISH, timeZone: 'America/New_York' });
    const again = draw(null);
    enter('10/28/2026 04:30:00 PM');
    expect(again).toEqual([{ '': evening }]);
  });

  it('sends nothing for text that is not a date, and shows its time again', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'UTC' });
    const sent = draw(evening);
    enter('not a date');
    expect(sent).toEqual([]);
    expect(input().value).toBe('10/28/2026 08:30:00 PM');
  });

  it('sends null for an emptied field', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'UTC' });
    const sent = draw(evening);
    enter('');
    expect(sent).toEqual([{ '': null }]);
  });

  it('reads HH:mm in the Time field of an empty picker as HH:mm:00', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'UTC' });
    const sent = draw(null);
    act(() => input().focus());
    // the popover opens after its transition
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    const time = document.querySelector<HTMLInputElement>('input[type=time]')!;
    expect(time.value).toBe('12:00');
    act(() => {
      time.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(sent).toHaveLength(1);
    const date = sent[0]![''] as Date;
    expect(Number.isNaN(date.getTime())).toBe(false);
    expect(date.toISOString()).toMatch(/T12:00:00\.000Z$/);
  });
});
