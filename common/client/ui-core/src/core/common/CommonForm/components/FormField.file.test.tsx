// @vitest-environment jsdom
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FormField } from './FormField.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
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
  vi.restoreAllMocks();
});

function renderedAccept(field: FormVariable): string | null {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <FormField field={field} value={null} onChange={() => {}} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  const input = container.querySelector('input[type="file"]');
  expect(input).not.toBeNull();
  return input!.getAttribute('accept');
}

describe("a bytes field's file input", () => {
  // A brick's File input, such as read_table's, takes any file
  it('accepts any file when the field names no type', () => {
    const field = {
      name: 'file',
      type: 'bytes',
      container: 'scalar',
    } as FormVariable;
    expect(renderedAccept(field)).toBeNull();
  });

  it('keeps the types a field names', () => {
    const field = {
      name: 'picture',
      type: 'bytes',
      container: 'scalar',
      accept: 'image/*',
    } as FormVariable;
    expect(renderedAccept(field)).toBe('image/*');
  });
});
