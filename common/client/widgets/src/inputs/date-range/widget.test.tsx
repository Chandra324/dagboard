// @vitest-environment jsdom
// The Date Range in the chosen time zone: its days are the days there, and it sends each as
// a date, the day's start in UTC, as the Date Picker does, so a brick gets the same dates in any
// time zone.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { toWireTypesValue } from '@microquant/model/core/utils/converters/wire-types-value-converter';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DateRangeInputWidgetProps } from './config.ts';
import DateRangeWidget from './widget.tsx';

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

type Outputs = DateRangeInputWidgetProps['outputs'];

/** Draws the Date Range from `from` to `to`, keeping the outputs it sends. */
function draw(from: Date | null, to: Date | null) {
  const sent: Outputs[] = [];
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <DateRangeWidget
            label="Period"
            disabled={false}
            required={false}
            settings={{ CSS: '' }}
            inputs={{}}
            outputs={{ from_date: from, to_date: to }}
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

/** What a brick gets for a date: its timestamp on the wire. */
const wire = (date: Date | null) => toWireTypesValue({ name: 'd', type: 'date', container: 'scalar', value: date });

const day = (d: number) => new Date(Date.UTC(2026, 9, d));

describe('the Date Range', () => {
  it('shows its dates as the same days in any time zone', async () => {
    for (const timeZone of ['Asia/Tokyo', 'Pacific/Honolulu', null]) {
      await chooseLocale({ ...ENGLISH, formats: 'en-GB', timeZone });
      draw(day(28), day(30));
      expect(input().value, String(timeZone)).toBe('28/10/2026 - 30/10/2026');
    }
  });

  it('sends the days typed as dates, so a brick gets the same values in any time zone', async () => {
    const bricks = [];
    for (const timeZone of ['Asia/Tokyo', 'Pacific/Honolulu', null]) {
      await chooseLocale({ ...ENGLISH, formats: 'en-GB', timeZone });
      const sent = draw(null, null);
      enter('28/10/2026 - 30/10/2026');
      expect(sent, String(timeZone)).toEqual([{ from_date: day(28), to_date: day(30) }]);
      bricks.push([wire(sent[0]!.from_date), wire(sent[0]!.to_date)]);
    }
    expect(bricks[0]).toEqual([
      { scalar: { timestamp: '2026-10-28T00:00:00Z' } },
      { scalar: { timestamp: '2026-10-30T00:00:00Z' } },
    ]);
    expect(bricks[1]).toEqual(bricks[0]);
    expect(bricks[2]).toEqual(bricks[0]);
  });

  it('puts typed days in order when the later one comes first', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-GB' });
    const sent = draw(null, null);
    enter('30/10/2026 - 28/10/2026');
    expect(sent).toEqual([{ from_date: day(28), to_date: day(30) }]);
    expect(input().value).toBe('28/10/2026 - 30/10/2026');
  });

  it('shows the days in order when they are the range it already holds', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-GB' });
    const sent = draw(day(28), day(30));
    enter('30/10/2026 - 28/10/2026');
    expect(input().value).toBe('28/10/2026 - 30/10/2026');
    expect(sent.every((o) => o.from_date! <= o.to_date!)).toBe(true);
  });
});
