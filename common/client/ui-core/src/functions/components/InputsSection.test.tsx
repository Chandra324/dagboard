// @vitest-environment jsdom
// The brick editor's Inputs: an input with a default shows the default a run uses, and one
// cleared runs with its default again.
import { act, useState } from 'react';
import { MantineProvider } from '@mantine/core';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { encodeInputs } from '../utils/last-run.ts';
import { clearsInput, inputField, InputsSection } from './InputsSection.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const N = {
  name: 'n',
  type: 'int',
  container: 'scalar',
  defaultValue: 5,
} as NamedVariable;

let root: Root;
let container: HTMLDivElement;
let values: NamedVariable[];

beforeEach(() => {
  // Mantine reads the preferred color scheme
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
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Inputs({ initial }: { initial: NamedVariable[] }) {
  const [namedValues, setNamedValues] = useState(initial);
  values = namedValues;
  return (
    <InputsSection
      namedValues={namedValues}
      setNamedValues={setNamedValues}
      errorsMap={{}}
      validateField={() => undefined}
      onFieldValidationChange={() => {}}
    />
  );
}

const render = (initial: NamedVariable[]) =>
  act(() =>
    root.render(
      <MantineProvider>
        <Inputs initial={initial} />
      </MantineProvider>
    )
  );

const input = () => container.querySelector<HTMLInputElement>('input')!;

/** Types a new value in the field, as React sees it. */
function type(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )!.set!;
  act(() => {
    setValue.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe("a brick's defaulted input", () => {
  it('shows its default, and a run sends no value for it, so the brick uses the default', () => {
    render([N]);
    expect(input().value).toBe('5');
    expect(values[0]!.fixtureValue).toBeUndefined();
    expect(encodeInputs(values).items).toEqual([]);
  });

  it('shows the value typed in, which a run sends', () => {
    render([N]);
    type('7');
    expect(input().value).toBe('7');
    expect(values[0]!.fixtureValue).toBe(7);
    expect(encodeInputs(values).items).toHaveLength(1);
  });

  it('cleared, shows empty with its default as the placeholder, and runs with the default', () => {
    render([{ ...N, fixtureValue: 7 } as NamedVariable]);
    expect(input().value).toBe('7');
    type('');
    expect(input().value).toBe('');
    expect(input().placeholder).toBe('5');
    expect(values[0]!.fixtureValue).toBeUndefined();
    expect(encodeInputs(values).items).toEqual([]);
    type('3');
    expect(input().value).toBe('3');
    expect(values[0]!.fixtureValue).toBe(3);
  });

  it('without a default, shows its fixture as before', () => {
    render([{ ...N, defaultValue: undefined } as NamedVariable]);
    expect(input().value).toBe('0');
  });
});

describe('inputField', () => {
  it("shows a fixture over the default, and the default where there's none", () => {
    expect(
      inputField({ ...N, fixtureValue: 2 } as NamedVariable, false).value
    ).toBe(2);
    expect(inputField(N, false).value).toBe(5);
    expect(inputField(N, true)).toEqual({
      field: { ...N, placeholder: '5' },
      value: '',
    });
  });
});

describe('clearsInput', () => {
  it('takes an empty number field as cleared, and not an empty text', () => {
    expect(clearsInput(N, '')).toBe(true);
    expect(clearsInput(N, null)).toBe(true);
    expect(clearsInput(N, 0)).toBe(false);
    expect(clearsInput({ ...N, type: 'str' } as NamedVariable, '')).toBe(false);
    expect(clearsInput({ ...N, type: 'str' } as NamedVariable, null)).toBe(
      true
    );
  });
});
