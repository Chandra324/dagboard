// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import FloatInputWidget from './float-input/widget.tsx';
import IntegerInputWidget from './int-input/widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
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

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Sent = { '': number }[];

/** Draws an Int or Float Input as an input panel does, keeping the outputs it sends. */
function draw(kind: 'int' | 'float', value: number) {
  const sent: Sent = [];
  const Widget = kind === 'int' ? IntegerInputWidget : FloatInputWidget;
  act(() =>
    root.render(
      <MantineProvider>
        <Widget
          label="n"
          disabled={false}
          required={false}
          settings={{ CSS: '' }}
          inputs={{}}
          outputs={{ '': value }}
          onWidgetUpdate={(outputs) => sent.push(outputs as Sent[number])}
        />
      </MantineProvider>
    )
  );
  return sent;
}

const numberInput = () => container.querySelector<HTMLInputElement>('input')!;

/** Types `text` in the number input, as a person replaces what it holds, then waits. */
async function type(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )!.set!;
  act(() => {
    numberInput().focus();
    setValue.call(numberInput(), text);
    numberInput().dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => vi.advanceTimersByTime(1_000));
}

async function blur() {
  act(() => numberInput().blur());
  await act(async () => vi.advanceTimersByTime(1_000));
}

describe.each(['int', 'float'] as const)('the %s Input', (kind) => {
  const partials = kind === 'int' ? ['-'] : ['-', '.', '-.'];

  it.each(partials)(
    'sends nothing for %j, and goes back to its value on blur',
    async (text) => {
      const sent = draw(kind, 3);
      await type(text);
      expect(sent).toEqual([]);
      expect(numberInput().value).toBe(text);
      await blur();
      expect(sent).toEqual([]);
      expect(numberInput().value).toBe('3');
    }
  );

  it('sends a negative number once it is typed', async () => {
    const sent = draw(kind, 3);
    await type('-');
    await type('-5');
    expect(sent).toEqual([{ '': -5 }]);
  });

  it('drops an update still waiting when the text turns partial', async () => {
    const sent = draw(kind, 3);
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!;
    act(() => {
      numberInput().focus();
      setValue.call(numberInput(), '4');
      numberInput().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await type('-');
    expect(sent).toEqual([]);
    expect(numberInput().value).toBe('-');
  });
});

it('the Int Input never sends a whole number past what JavaScript holds exactly', async () => {
  const sent = draw('int', 3);
  await type('1234567890123456');
  await type('12345678901234567');
  expect(sent).toEqual([{ '': 1234567890123456 }]);
  expect(numberInput().value).toBe('1234567890123456');
});

it('the Float Input sends a decimal typed after a partial one', async () => {
  const sent = draw('float', 3);
  await type('.');
  await type('.5');
  expect(sent).toEqual([{ '': 0.5 }]);
});

describe('the Float Input', () => {
  it.each([
    ['1e-5', 0.00001],
    ['2.5E3', 2500],
    ['-1e-13', -1e-13],
    ['0.0000000000001', 1e-13],
  ])('sends %s as the number it is', async (text, num) => {
    const sent = draw('float', 3);
    await type(text);
    expect(sent).toEqual([{ '': num }]);
    expect(numberInput().value).toBe(text);
  });

  it('sends nothing on the way to an exponent', async () => {
    const sent = draw('float', 3);
    for (const text of ['1e', '1e-']) await type(text);
    expect(sent).toEqual([]);
    await blur();
    expect(numberInput().value).toBe('3');
  });

  it('refuses text that cannot be a number', async () => {
    const sent = draw('float', 3);
    await type('1x');
    expect(sent).toEqual([]);
    expect(numberInput().value).toBe('3');
  });

  it('shows a small value from elsewhere as it is', () => {
    draw('float', 1e-13);
    expect(numberInput().value).toBe('1e-13');
    draw('float', 1.23e-10);
    expect(numberInput().value).toBe('1.23e-10');
  });

  it('shows NaN, a float with no value, as an empty input', () => {
    draw('float', NaN);
    expect(numberInput().value).toBe('');
  });

  it('steps by 0.1 with the arrow keys, without float noise', async () => {
    const sent = draw('float', 0.2);
    act(() => {
      numberInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(sent).toEqual([{ '': 0.3 }]);
  });
});


describe('the Float Input in formats with a decimal comma', () => {
  afterEach(() => chooseLocale(ENGLISH));

  it('takes 1,5 typed a key at a time as 1.5', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    const sent = draw('float', 3);
    for (const text of ['1', '1,', '1,5']) await type(text);
    expect(sent.at(-1)).toEqual({ '': 1.5 });
    expect(numberInput().value).toBe('1,5');
  });

  it('still takes a point, and shows a value from elsewhere with a comma', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    const sent = draw('float', 0.25);
    expect(numberInput().value).toBe('0,25');
    await type('2.5');
    expect(sent).toEqual([{ '': 2.5 }]);
  });
});

it('the Float Input in English formats keeps a comma out', async () => {
  const sent = draw('float', 3);
  for (const text of ['1', '1,', '15']) await type(text);
  expect(sent).toEqual([{ '': 1 }, { '': 15 }]);
});
