// @vitest-environment jsdom
// A number field reads what's typed or pasted as a number, or refuses it: it never keeps the
// digits of text that isn't one as another number, such as 1e-5 as -15, or 1.5e3 as 1.
import { act, useState } from 'react';
import { MantineProvider } from '@mantine/core';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import CustomNumberInput from './CustomNumberInput.tsx';

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme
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
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await chooseLocale(ENGLISH);
});

/** Draws a field holding 3, which keeps each value it's sent, as a form does. */
function draw(kind: 'decimal' | 'whole', props: { min?: number; step?: number } = {}) {
  const sent: (number | string)[] = [];
  function Field() {
    const [value, setValue] = useState<number | string>(3);
    return (
      <CustomNumberInput
        {...props}
        value={value}
        allowDecimal={kind === 'decimal'}
        precision={kind === 'decimal' ? 12 : 0}
        onChange={(next) => {
          sent.push(next);
          setValue(next);
        }}
      />
    );
  }
  act(() =>
    root.render(
      <MantineProvider>
        <Field />
      </MantineProvider>
    )
  );
  return sent;
}


const field = () => container.querySelector<HTMLInputElement>('input')!;

/** Puts `text` in the field in place of what it holds, as typing or a paste ends there. */
function enter(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    field().focus();
    setValue.call(field(), text);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Pastes `text` over the whole field, as the browser does: a paste event, then the text. */
function paste(text: string) {
  act(() => field().focus());
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { getData: (type: string) => (type === 'text/plain' ? text : '') },
  });
  act(() => {
    field().dispatchEvent(event);
  });
  if (!event.defaultPrevented) enter(text);
}

describe('a decimal number field', () => {
  it.each([
    ['1e-5', 0.00001],
    ['0.0000000000001', 1e-13],
    ['0.123456789012', 0.123456789012],
    ['-0.5', -0.5],
  ])('takes %s pasted as %s', (text, num) => {
    const sent = draw('decimal');
    paste(text);
    expect(sent).toEqual([num]);
    expect(field().value).toBe(text);
  });

  it.each(['1\t2', '1,234.5', '12%'])('refuses %j pasted, and keeps what it had', (text) => {
    const sent = draw('decimal');
    paste(text);
    expect(sent).toEqual([]);
    expect(field().value).toBe('3');
  });

  it('sends nothing on the way to a number, and goes back to its value on blur', () => {
    const sent = draw('decimal');
    enter('-');
    expect(sent).toEqual([]);
    expect(field().value).toBe('-');
    act(() => field().blur());
    expect(field().value).toBe('3');
  });

  it('sends an empty text once emptied', () => {
    const sent = draw('decimal');
    enter('');
    expect(sent).toEqual(['']);
  });

  it('reads the chosen formats’ decimal comma', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    const sent = draw('decimal');
    paste('2,5');
    expect(sent).toEqual([2.5]);
    expect(field().value).toBe('2,5');
  });

  it('steps by its step with the arrow keys', () => {
    const sent = draw('decimal', { step: 0.1 });
    act(() => {
      field().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    expect(sent).toEqual([3.1]);
  });
});

describe('a whole-number field', () => {
  it('takes digits pasted as they are', () => {
    const sent = draw('whole');
    paste('42');
    expect(sent).toEqual([42]);
  });

  it('takes a whole number written otherwise, such as 1.5e3, as that number', () => {
    const sent = draw('whole');
    paste('1.5e3');
    expect(sent).toEqual([1500]);
    expect(field().value).toBe('1500');
  });

  it.each(['12.5', '12\t13', '-3.9'])('refuses %j pasted, and keeps what it had', (text) => {
    const sent = draw('whole');
    paste(text);
    expect(sent).toEqual([]);
    expect(field().value).toBe('3');
  });

  it('refuses 2,5 pasted in formats with a decimal comma, rather than taking 25', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    const sent = draw('whole');
    paste('2,5');
    expect(sent).toEqual([]);
    expect(field().value).toBe('3');
  });

  it('refuses a digit typed past the largest whole number JavaScript holds exactly', () => {
    const sent = draw('whole');
    // Mantine sends a long number as its text, which reads as the same number
    enter('9007199254740991');
    enter('90071992547409919');
    expect(sent.map(Number)).toEqual([9007199254740991]);
    expect(field().value).toBe('9007199254740991');
    enter('-9007199254740991');
    enter('-90071992547409911');
    expect(sent.map(Number)).toEqual([9007199254740991, -9007199254740991]);
    expect(field().value).toBe('-9007199254740991');
  });

  it('refuses digits pasted past it, such as twenty nines', () => {
    const sent = draw('whole');
    paste('99999999999999999999');
    expect(sent).toEqual([]);
    expect(field().value).toBe('3');
  });

  it('keeps a pasted whole number within its minimum', () => {
    const sent = draw('whole', { min: 1 });
    paste('-1e1');
    expect(sent).toEqual([1]);
  });
});
