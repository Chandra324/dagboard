// @vitest-environment jsdom
// The Edit panel form: a panel may have no title, and then shows none, so an empty title
// is fine; a blank one is saved as no title, a short one such as "Q1" is fine, and the title saved
// is trimmed.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { OutputPanel } from '@microquant/model/dashboards/types/DashboardWrapper';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OutputPanelEditSettingsForm } from './OutputPanelEditSettingsForm.tsx';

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
let saved: [string, boolean][];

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

function render(title: string) {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <OutputPanelEditSettingsForm
            outputPanel={{ title, collapsible: false } as OutputPanel}
            onSave={(title, collapsible) => saved.push([title, collapsible])}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
}

const input = () =>
  document.querySelector<HTMLInputElement>('[data-tour="form-title"]')!;
const saveButton = () =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent === 'Save'
  )!;

/** Types `value` into the title, and leaves the field, which shows its error. */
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

describe('OutputPanelEditSettingsForm', () => {
  it('saves a short title such as "Q1"', () => {
    render('Prices');
    type('Q1');

    expect(document.body.textContent).not.toContain('at least');
    expect(saveButton().disabled).toBe(false);
    act(() => saveButton().click());

    expect(saved).toEqual([['Q1', false]]);
  });

  it('saves an empty title as no title', () => {
    render('Prices');
    type('');

    expect(saveButton().disabled).toBe(false);
    act(() => saveButton().click());

    expect(saved).toEqual([['', false]]);
  });

  it('saves a blank title as no title, and trims the others', () => {
    render('Prices');
    type('   ');
    act(() => saveButton().click());
    type('  Q1 ');
    act(() => saveButton().click());

    expect(saved).toEqual([
      ['', false],
      ['Q1', false],
    ]);
  });
});
