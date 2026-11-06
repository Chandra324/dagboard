// @vitest-environment jsdom
// The pickers on a day the browser's clock skips an hour: a day picked is that day, and a
// time typed is that time in the chosen time zone, whatever the browser's clock does that day.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import CustomDate from './CustomDate.tsx';
import CustomDateTime from './CustomDateTime.tsx';

// The browser's time zone, which Node reads from TZ whenever it changes
const env = (globalThis as unknown as { process: { env: { TZ?: string } } }).process.env;
const browserZone = env.TZ;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme and the breakpoints
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

let root: Root | undefined;
afterEach(async () => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  env.TZ = browserZone;
  await chooseLocale(ENGLISH);
});

/** Renders `element`, focuses its field to open its popover, and resolves to the field. */
async function opened(element: React.ReactElement): Promise<HTMLInputElement> {
  await chooseLocale({ ...ENGLISH, formats: 'en-US' });
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>{element}</MantineEmotionProvider>
      </MantineProvider>
    )
  );
  const input = container.querySelector('input')!;
  act(() => input.focus());
  // The popover shows after its transition
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  return input;
}

/** Clicks the calendar's `day` of the month it shows. */
function clickDay(day: number): void {
  const button = [...document.querySelectorAll<HTMLButtonElement>('.mantine-DatePicker-day')].find(
    (b) => !b.hasAttribute('data-outside') && b.textContent === String(day)
  );
  act(() => button!.click());
}

describe('with the browser in Santiago, whose clock skips midnight on Sep 6 2026', () => {
  it('a Date Picker sends the day picked at midnight in UTC', async () => {
    env.TZ = 'America/Santiago';
    const onChange = vi.fn();
    await opened(<CustomDate value={new Date(Date.UTC(2026, 8, 1))} onChange={onChange} />);
    expect(document.querySelector('[data-selected]')?.textContent).toBe('1');
    clickDay(6);
    expect(onChange).toHaveBeenLastCalledWith(new Date('2026-09-06T00:00:00Z'));
  });
});

describe('with the browser in Berlin and Tokyo chosen, on Mar 29 2026', () => {
  // 02:30 on Mar 29 in Tokyo, a time Berlin's clock skips that day
  const tokyoNight = new Date('2026-03-28T17:30:00Z');

  it('a DateTime Picker shows 02:30, and sends 02:30 typed', async () => {
    env.TZ = 'Europe/Berlin';
    const onChange = vi.fn();
    const input = await opened(
      <CustomDateTime value={tokyoNight} onChange={onChange} timeZone="Asia/Tokyo" />
    );
    expect(input.value).toMatch(/^03\/29\/2026 02:30/);
    const time = document.querySelector<HTMLInputElement>('input[type="time"]')!;
    expect(time.value).toBe('02:30:00');
    expect(document.querySelector('[data-selected]')?.textContent).toBe('29');

    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(time, '02:45:00');
      time.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => time.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(onChange).toHaveBeenLastCalledWith(new Date('2026-03-28T17:45:00Z'));
  });

  it("a DateTime Picker's day picked starts at that day's midnight in Tokyo", async () => {
    env.TZ = 'Europe/Berlin';
    const onChange = vi.fn();
    await opened(<CustomDateTime value={tokyoNight} onChange={onChange} timeZone="Asia/Tokyo" />);
    clickDay(30);
    expect(onChange).toHaveBeenLastCalledWith(new Date('2026-03-29T15:00:00Z'));
  });
});
