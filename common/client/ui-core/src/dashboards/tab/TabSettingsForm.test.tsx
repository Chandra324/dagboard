// @vitest-environment jsdom
// The Edit tab form: a tab's name is its only label in the tab bar, so an empty or blank
// one is refused, a short one such as "Q1" is fine, and the name saved is trimmed.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TabSettingsForm, tabNameError } from './TabSettingsForm.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let saved: string[];

beforeEach(() => {
  // Mantine reads the color scheme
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
  saved = [];
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

function render(name: string) {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <TabSettingsForm name={name} onSave={(name) => saved.push(name)} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
}

const input = () =>
  document.querySelector<HTMLInputElement>('[data-tour="form-name"]')!;
const saveButton = () =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent === 'Save'
  )!;

/** Types `value` into the name, and leaves the field, which shows its error. */
function type(value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => {
    input().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
}

/** Submits the form as Enter in the field does, whether Save is enabled or not. */
function submit() {
  act(() => {
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

describe('tabNameError', () => {
  it('refuses an empty, missing or blank name', () => {
    expect(tabNameError('')).toBe('Name is required');
    expect(tabNameError(null)).toBe('Name is required');
    expect(tabNameError(undefined)).toBe('Name is required');
    expect(tabNameError('   ')).toBe('Name is required');
  });

  it('takes any other name, however short', () => {
    expect(tabNameError('Q')).toBeUndefined();
    expect(tabNameError('Q1')).toBeUndefined();
    expect(tabNameError('Revenue')).toBeUndefined();
  });
});

describe('TabSettingsForm', () => {
  it('saves a short name such as "Q1"', () => {
    render('Tab 1');
    type('Q1');

    expect(document.body.textContent).not.toContain('Name is required');
    expect(saveButton().disabled).toBe(false);
    act(() => saveButton().click());

    expect(saved).toEqual(['Q1']);
  });

  it('refuses an empty name, with a message, and keeps Save disabled', () => {
    render('Tab 1');
    type('');

    expect(document.body.textContent).toContain('Name is required');
    expect(saveButton().disabled).toBe(true);
    submit();

    expect(saved).toEqual([]);
  });

  it('refuses a blank name, even when submitted with Enter', () => {
    render('Tab 1');
    type('   ');

    expect(document.body.textContent).toContain('Name is required');
    submit();

    expect(saved).toEqual([]);
  });

  it('trims the name it saves', () => {
    render('Tab 1');
    type('  Q1 ');
    submit();

    expect(saved).toEqual(['Q1']);
  });
});
