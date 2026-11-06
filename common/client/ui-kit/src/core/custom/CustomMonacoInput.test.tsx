// @vitest-environment jsdom
// The CSS editor's Monaco theme follows the color scheme the page shows, including a switch while
// it's open, and its label is in the inputs' dimmed color.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';

import { CustomMonacoInput } from './CustomMonacoInput.tsx';

// Monaco loads from a CDN, so the editor is a stand-in that keeps the props it's given
const editor = vi.hoisted(() => ({
  themes: [] as (string | undefined)[],
  defined: [] as string[],
}));
vi.mock('@monaco-editor/react', () => ({
  Editor: function Editor({
    theme,
    beforeMount,
  }: {
    theme?: string;
    beforeMount?: (monaco: unknown) => void;
  }) {
    if (editor.defined.length == 0)
      beforeMount?.({
        editor: { defineTheme: (name: string) => editor.defined.push(name) },
      });
    editor.themes.push(theme);
    return <div data-editor />;
  },
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme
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
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function render(scheme: 'light' | 'dark') {
  act(() =>
    root!.render(
      <MantineProvider stylesTransform={emotionTransform} forceColorScheme={scheme}>
        <MantineEmotionProvider>
          <CustomMonacoInput language="css" label="CSS" value="" onChange={() => {}} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
}

test('defines its themes before it mounts and follows a switch of the color scheme', () => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);

  render('light');
  expect(editor.defined).toEqual(['mq-dark', 'mq-light']);
  expect(editor.themes.at(-1)).toBe('mq-light');

  render('dark');
  expect(editor.themes.at(-1)).toBe('mq-dark');

  render('light');
  expect(editor.themes.at(-1)).toBe('mq-light');

  const label = container.querySelector<HTMLElement>('[data-editor]')!.previousElementSibling as HTMLElement;
  expect(label.textContent).toBe('CSS');
  expect(label.style.color).toBe('var(--mantine-color-dimmed)');
});
