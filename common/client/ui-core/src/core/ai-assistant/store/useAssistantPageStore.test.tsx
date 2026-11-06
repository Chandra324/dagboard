// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  pageOf,
  useAssistantPageStore,
  useProvideAssistantPage,
  withPage,
  type AssistantPage,
} from './useAssistantPageStore.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const PRICES: AssistantPage = {
  kind: 'dagboard',
  path: '_private/prices',
  title: 'Prices',
};
const TIMES21: AssistantPage = {
  kind: 'brick',
  path: '_private/times21',
  title: 'times21',
};

function Page({ page }: { page?: AssistantPage }) {
  useProvideAssistantPage(page);
  return null;
}

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
  useAssistantPageStore.setState({ page: undefined });
});

afterEach(() => {
  act(() => root.unmount());
});

const page = () => useAssistantPageStore.getState().page;

describe('the page beside the assistant', () => {
  it('is the dagboard or brick open, and none once it closes', () => {
    act(() => root.render(<Page page={PRICES} />));
    expect(page()).toEqual(PRICES);

    act(() => root.render(<Page page={TIMES21} />));
    expect(page()).toEqual(TIMES21);

    act(() => root.render(<Page />));
    expect(page()).toBeUndefined();
  });

  it("isn't cleared by a page that closes after the next one said its own", () => {
    const other = createRoot(document.createElement('div'));
    act(() => root.render(<Page page={PRICES} />));
    act(() => other.render(<Page page={TIMES21} />));
    act(() => root.unmount());
    expect(page()).toEqual(TIMES21);
    act(() => other.unmount());
    expect(page()).toBeUndefined();
    root = createRoot(container);
  });

  it('goes first in the question, which the panel shows apart', () => {
    const message = withPage('Explain this dagboard', PRICES);
    expect(message).toBe(
      '[On the dagboard "Prices" (_private/prices)]\nExplain this dagboard'
    );
    expect(pageOf(message)).toEqual({
      question: 'Explain this dagboard',
      page: PRICES,
    });
    expect(withPage('Hello', undefined)).toBe('Hello');
    expect(pageOf('Hello')).toEqual({ question: 'Hello' });
  });

  it('reads back names with brackets and quotes', () => {
    for (const name of [
      'Sales (2024)',
      'Q1 :) report',
      'Plan [draft]',
      'a) (b',
      "R's (glm) ]",
    ]) {
      const page: AssistantPage = {
        kind: 'dagboard',
        path: `_private/${name}`,
        title: name,
      };
      expect(pageOf(withPage('Explain this dagboard', page))).toEqual({
        question: 'Explain this dagboard',
        page,
      });
    }
    const quoted: AssistantPage = {
      kind: 'dagboard',
      path: '_private/abc123',
      title: 'My "best" (v2)',
    };
    expect(pageOf(withPage('Explain (briefly)\nthis', quoted))).toEqual({
      question: 'Explain (briefly)\nthis',
      page: quoted,
    });
  });
});
