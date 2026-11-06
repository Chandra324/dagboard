// @vitest-environment jsdom
// The Date Picker's calendar in the chosen language, its weeks from the chosen formats' first day,
// and its field's day typed in the formats' order or as ISO's.
import 'dayjs/locale/de';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { addLanguage, chooseLocale, ENGLISH, type LocaleChoice } from '@microquant/model/core/i18n/locale';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import CustomDate from './CustomDate.tsx';

addLanguage('de', async () => ({ catalog: {} }));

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
  await chooseLocale(ENGLISH);
});

/** Renders the picker for Oct 3 2025 in `choice`, with `onChange`, and resolves to its field. */
async function picker(choice: LocaleChoice, onChange = vi.fn()): Promise<HTMLInputElement> {
  await chooseLocale(choice);
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <CustomDate value={new Date(Date.UTC(2025, 9, 3))} onChange={onChange} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return container.querySelector('input')!;
}

/** Types `text` in the field, as a paste puts it there. */
function fill(input: HTMLInputElement, text: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Types `text` in the field and presses Enter. */
function type(input: HTMLInputElement, text: string): void {
  fill(input, text);
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
}

/** Opens the calendar from the field, and resolves to its month and its weekdays' names, in order. */
async function calendar(input: HTMLInputElement): Promise<{ month: string; weekdays: string[] }> {
  act(() => input.focus());
  // The popover shows after its transition
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  return {
    month: document.querySelector('.mantine-DatePicker-calendarHeaderLevel')?.textContent ?? '',
    weekdays: [...document.querySelectorAll('.mantine-DatePicker-weekday')].map((day) => day.textContent ?? ''),
  };
}

describe('CustomDate', () => {
  it('shows its calendar in German, from Monday, and its day in German formats', async () => {
    const input = await picker({ language: 'de', formats: 'de-DE', timeZone: 'UTC' });
    expect(input.value).toBe('03.10.2025');
    const { month, weekdays } = await calendar(input);
    expect(month).toBe('Oktober 2025');
    expect(weekdays).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
  });

  it('keeps English from Sunday in US formats, with the month first', async () => {
    const input = await picker({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' });
    expect(input.value).toBe('10/03/2025');
    const { month, weekdays } = await calendar(input);
    expect(month).toBe('October 2025');
    expect(weekdays).toEqual(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
  });

  it("reads a typed day in the formats' order, or as ISO's, as that day in UTC", async () => {
    const changes = vi.fn();
    const us = await picker({ ...ENGLISH, formats: 'en-US', timeZone: 'Asia/Tokyo' }, changes);
    type(us, '11/04/2025');
    expect(changes).toHaveBeenLastCalledWith(new Date(Date.UTC(2025, 10, 4)));
    act(() => root?.unmount());

    const german = await picker({ language: 'de', formats: 'de-DE', timeZone: 'Asia/Tokyo' }, changes);
    type(german, '04.11.2025');
    expect(changes).toHaveBeenLastCalledWith(new Date(Date.UTC(2025, 10, 4)));
    type(german, '2025-12-24');
    expect(changes).toHaveBeenLastCalledWith(new Date(Date.UTC(2025, 11, 24)));
  });

  it('takes a day typed or pasted when the field loses the focus, and puts back its day for other text', async () => {
    const changes = vi.fn();
    const input = await picker({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' }, changes);
    act(() => input.focus());
    fill(input, '2024-01-15');
    act(() => input.blur());
    expect(changes).toHaveBeenLastCalledWith(new Date(Date.UTC(2024, 0, 15)));

    changes.mockClear();
    act(() => input.focus());
    fill(input, 'not a day');
    act(() => input.blur());
    expect(changes).not.toHaveBeenCalled();
    expect(input.value).toBe('10/03/2025');
  });
});
