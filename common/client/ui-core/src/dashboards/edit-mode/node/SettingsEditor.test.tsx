// @vitest-environment jsdom
// The node editor's settings: a built-in widget's show their names, descriptions and
// options' labels in the app's language, while the settings keep their English names as keys; an
// installed widget's and a brick's stay as written.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { addLanguage, chooseLocale, ENGLISH, PSEUDO_LOCALE } from '@microquant/model/core/i18n/locale';
import { pseudoLocalize } from '@microquant/model/core/i18n/pseudo';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import card from '@microquant/widgets/visualizations/card/config.ts';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { functionSettingError, functionSettingsConfig, SettingsEditor } from './Editor.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));
});

beforeEach(async () => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  await chooseLocale(ENGLISH);
});

const settings = card.settings as unknown as NamedVariable[];

async function draw(translated: boolean, updateNode = vi.fn()) {
  await act(async () =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <SettingsEditor
            settingsConfig={settings}
            settings={settings}
            nodeIcon={undefined}
            nodeTitle="Card"
            nodeToEdit={{ settings } as unknown as NodeType}
            updateNode={updateNode}
            errorsMap={{}}
            onFieldValidationChange={vi.fn()}
            validateField={() => null}
            translated={translated}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
}

const labels = () => [...container.querySelectorAll('label')].map((label) => label.textContent ?? '');

describe("A widget's settings", () => {
  it("show a built-in widget's names in the app's language", async () => {
    await draw(true);
    expect(labels()).toContain(pseudoLabel('Title Field'));
    expect(labels()).not.toContain('Title Field');
  });

  it("keep an installed widget's or a brick's names as written", async () => {
    await draw(false);
    expect(labels()).toContain('Title Field');
  });
});

// setInterval waits at most about 24.8 days, and refresh_milliseconds is an int32
describe("A Logic Brick's refresh interval", () => {
  const refresh = { name: 'refreshSeconds', type: 'int', container: 'scalar' } as NamedVariable;

  it("names the setting in the app's language", () => {
    expect(functionSettingsConfig().map(({ label }) => label)).toEqual([pseudoLabel('Refresh interval (seconds), 0 for no refresh')]);
  });

  it('takes 0 and an interval of up to 24 days', () => {
    for (const seconds of [0, 60, 2073600]) {
      expect(functionSettingError(refresh, seconds)).toBeUndefined();
    }
  });

  it('refuses one over 24 days, or below 0, naming the limit', () => {
    for (const seconds of [2073601, 3000000, 5000000, -1]) {
      // The message, in the pseudo-locale here, names 24 days and their seconds
      expect(functionSettingError(refresh, seconds)).toMatch(/ 24 .* \(2,073,600 /);
    }
  });
});

/** `text` in the pseudo-locale, as t() shows it. */
function pseudoLabel(text: string): string {
  const shown = pseudoLocalize(text);
  return `[${shown}${'~'.repeat(Math.ceil(shown.length * 0.35))}]`;
}
