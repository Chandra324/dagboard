// @vitest-environment jsdom
// A Logic Brick's docstring in the node editor: the brick's current one from the function
// catalogue, which a reopened dagboard's nodes don't carry, with its line breaks kept.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendProvider } from '../../../core/backend/BackendProvider.tsx';
import { fakeBackend } from '../../../core/backend/fake-backend.ts';
import { BrickDoc, docText } from './BrickDoc.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOC = `Hello world

    A table of the first n numbers and their squares.

    Args:
        n: how many rows.

    Returns:
        a table with the columns number and square.
    `;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function draw(catalogue: Record<string, FunctionInfoJson>, doc?: string) {
  const backend = fakeBackend({
    functionCatalog: { get: async (id: string) => catalogue[id] ?? null },
  });
  await act(async () =>
    root.render(
      <MantineProvider>
        <BackendProvider backend={backend}>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <BrickDoc functionId="_root.lib.hello" doc={doc} />
          </QueryClientProvider>
        </BackendProvider>
      </MantineProvider>
    )
  );
  // the catalogue's answer
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const shown = () => container.querySelector<HTMLElement>('[data-testid="brick-doc"]');

describe("A Logic Brick's docstring in its editor", () => {
  it("shows the catalogue's for a node that has none, as a reopened dagboard's", async () => {
    await draw({ '_root.lib.hello': { code: '', metadata: { doc: DOC, inputs: [], outputs: [] } } });
    expect(shown()?.textContent).toBe(docText(DOC));
  });

  it("shows the catalogue's over the node's, which may be older", async () => {
    await draw({ '_root.lib.hello': { code: '', metadata: { doc: 'New text', inputs: [], outputs: [] } } }, 'Old text');
    expect(shown()?.textContent).toBe('New text');
  });

  it("shows the node's when the catalogue doesn't have the brick", async () => {
    await draw({}, 'Picked text');
    expect(shown()?.textContent).toBe('Picked text');
  });

  it('shows nothing without a docstring', async () => {
    await draw({});
    expect(shown()).toBeNull();
  });

  it('keeps its line breaks', async () => {
    await draw({ '_root.lib.hello': { code: '', metadata: { doc: DOC, inputs: [], outputs: [] } } });
    expect(shown()?.style.whiteSpace).toBe('pre-wrap');
    expect(shown()?.textContent).toContain('squares.\n\nArgs:\n    n: how many rows.');
  });
});

describe('A docstring as it reads', () => {
  it("loses the indent its lines after the first share, as Python's inspect.cleandoc does", () => {
    expect(docText(DOC)).toBe(
      'Hello world\n\nA table of the first n numbers and their squares.\n\nArgs:\n    n: how many rows.\n\nReturns:\n    a table with the columns number and square.'
    );
  });

  it('loses the blank lines at its ends, and keeps one already at the margin as it is', () => {
    expect(docText('\n  Summary.\n\n  More.\n')).toBe('Summary.\n\nMore.');
    expect(docText('Summary.\n\nMore.')).toBe('Summary.\n\nMore.');
    expect(docText(undefined)).toBe('');
  });
});
