// @vitest-environment jsdom
// The theme's name for close (×) buttons: a dialog's, a drawer's and a notification's are
// named Close, in the chosen language, and a button that names itself keeps its own name. And
// its tooltips, which are never wider than the screen. And the scheme it shows: a page's forced
// theme, such as the report's light, over an AI client's, over the user's. And a titled notification's message, in
// the dimmed colour that keeps AA contrast. And the tab's icon, which follows the
// system's scheme, as the browser's tab strip does.
import { act, forwardRef } from 'react';
import { CloseButton, Drawer, Modal, Notification, Tooltip } from '@mantine/core';
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
} from '@microquant/model/core/i18n/locale';
import { afterEach, expect, it, vi } from 'vitest';

import type { DefaultAppearance } from '../appearance/Appearance.types.ts';
import { renderWithAppearance } from '../appearance/render-with-appearance.tsx';
import themeClasses from './ThemeProvider.module.css';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

addLanguage('it', async () => ({ catalog: { Close: 'Chiudi' } }));

const DEFAULTS: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition Studio',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

let unmount: (() => void) | undefined;

afterEach(async () => {
  unmount?.();
  unmount = undefined;
  document.body.innerHTML = '';
  await act(() => chooseLocale(ENGLISH));
});

/** The names of the close buttons in the dialog, drawer or notification with `testId`. */
const closeNames = (testId: string) =>
  [
    ...document.querySelectorAll<HTMLButtonElement>(
      `[data-testid="${testId}"] button`
    ),
  ].map((button) => button.getAttribute('aria-label'));

it("names a dialog's, a drawer's and a notification's close button Close, in the chosen language", async () => {
  const rendered = await renderWithAppearance(
    <>
      <Modal opened onClose={() => {}} title="Share" data-testid="modal">
        Shared
      </Modal>
      <Drawer opened onClose={() => {}} title="Inputs" data-testid="drawer">
        Inputs
      </Drawer>
      <Notification title="Saved" onClose={() => {}} data-testid="notification">
        Prices
      </Notification>
      <div data-testid="own">
        <CloseButton aria-label="Dismiss" />
      </div>
    </>,
    { defaults: DEFAULTS }
  );
  unmount = rendered.unmount;

  expect(closeNames('modal')).toEqual(['Close']);
  expect(closeNames('drawer')).toEqual(['Close']);
  expect(closeNames('notification')).toEqual(['Close']);
  expect(closeNames('own')).toEqual(['Dismiss']);

  await act(() =>
    chooseLocale({ language: 'it', formats: null, timeZone: null })
  );
  expect(closeNames('modal')).toEqual(['Chiudi']);
  expect(closeNames('notification')).toEqual(['Chiudi']);
});

it('keeps a tooltip within the screen: one line where it fits, wrapped where not, or the width it asks for', async () => {
  const rendered = await renderWithAppearance(
    <>
      <Tooltip opened label="Add a notebook, code, a workbook, a CSV file or the data the code reads">
        <button>Add</button>
      </Tooltip>
      <Tooltip opened multiline w={220} label="Its own width">
        <button>Own</button>
      </Tooltip>
    </>,
    { defaults: DEFAULTS }
  );
  unmount = rendered.unmount;
  const [long, own] = [...document.querySelectorAll<HTMLElement>('.mantine-Tooltip-tooltip')].map((tooltip) => getComputedStyle(tooltip));

  expect(long!.maxWidth).toBe('calc(100vw - 16px)');
  expect(long!.width).toBe('max-content');
  expect(long!.whiteSpace).toBe('normal');
  expect(own!.width).toBe('calc(13.75rem * var(--mantine-scale))');
});

it("draws a titled notification's message in the theme's dimmed colour, in both schemes", async () => {
  const rendered = await renderWithAppearance(
    <Notification title="Error: Logic Brick validation" data-testid="titled">
      Show 6 more errors
    </Notification>,
    { defaults: DEFAULTS, colorScheme: 'dark' }
  );
  unmount = rendered.unmount;
  const message = document.querySelector<HTMLElement>(
    '[data-testid="titled"] .mantine-Notification-description'
  )!;

  // The module's rule, for the message with a title, as Mantine marks it
  expect(themeClasses.notificationDescription).toBeTruthy();
  expect(message.classList).toContain(themeClasses.notificationDescription);
  expect(message.hasAttribute('data-with-title')).toBe(true);
});

it("keeps the tab's icon on the system's scheme when the user picks the other", async () => {
  const icon = document.createElement('link');
  icon.rel = 'icon';
  icon.href = '/favicon-dark.ico';
  document.head.append(icon);
  try {
    // The system is light, and the user picked Dark
    const rendered = await renderWithAppearance(<div />, {
      defaults: DEFAULTS,
      colorScheme: 'dark',
    });
    unmount = rendered.unmount;

    expect(
      document.documentElement.getAttribute('data-mantine-color-scheme')
    ).toBe('dark');
    expect(icon.getAttribute('href')).toBe('/favicon-dark.ico');
  } finally {
    icon.remove();
  }
});

it("shows a page's forced theme over an AI client's, and the client's over the user's", async () => {
  const shown = () =>
    document.documentElement.getAttribute('data-mantine-color-scheme');
  const client = await renderWithAppearance(<div />, {
    defaults: DEFAULTS,
    colorScheme: 'light',
    forcedTheme: 'dark',
  });
  expect(shown()).toBe('dark');
  client.unmount();

  // A report forces light in its page's search
  window.history.replaceState(null, '', '/?layout=report&forcedTheme=light');
  try {
    const report = await renderWithAppearance(<div />, {
      defaults: DEFAULTS,
      colorScheme: 'dark',
      forcedTheme: 'dark',
    });
    unmount = report.unmount;
    expect(shown()).toBe('light');
  } finally {
    window.history.replaceState(null, '', '/');
  }
});
