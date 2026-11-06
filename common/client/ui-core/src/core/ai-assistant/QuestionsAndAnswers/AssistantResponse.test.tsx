// @vitest-environment jsdom
// An assistant's answer: its Markdown's tables, links and task lists show as such, a link
// opens in a new tab and only http:, https: and mailto: ones are links, raw HTML stays text, and
// other text and code show as written.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AssistantResponse, safeHref } from './AssistantResponse.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLElement | undefined;

beforeEach(() => {
  // Mantine reads the color scheme's media query, which jsdom lacks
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
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = container = undefined;
});

function render(chat: string): HTMLElement {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <AssistantResponse chat={chat} />
      </MantineProvider>
    )
  );
  return container.querySelector<HTMLElement>('[data-testid="assistant-answer"]')!;
}

const cells = (row: Element) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent);

describe('AssistantResponse', () => {
  it('shows a table with its header row, a link that opens in a new tab, and a task list', () => {
    const answer = render(
      [
        'See [the docs](https://microquant.io/docs) or <https://microquant.io>.',
        '',
        '| Brick | Rows |',
        '|---|--:|',
        '| prices | 10 |',
        '| **trades** | 20 |',
        '',
        '- [x] import the prices',
        '- [ ] chart them',
      ].join('\n')
    );

    const rows = [...answer.querySelectorAll('table tr')];
    expect(rows.map(cells)).toEqual([
      ['Brick', 'Rows'],
      ['prices', '10'],
      ['trades', '20'],
    ]);
    expect(answer.querySelectorAll('thead th')).toHaveLength(2);
    expect(answer.querySelector('tbody strong')?.textContent).toBe('trades');

    const links = [...answer.querySelectorAll('a')];
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['the docs', 'https://microquant.io/docs'],
      ['https://microquant.io', 'https://microquant.io'],
    ]);
    for (const link of links) {
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    }

    const items = [...answer.querySelectorAll('ul li')];
    expect(items.map((item) => item.textContent)).toEqual(['import the prices', 'chart them']);
    const boxes = items.map((item) => item.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
    expect(boxes.map((box) => [box.checked, box.disabled])).toEqual([
      [true, true],
      [false, true],
    ]);
  });

  it('keeps only http:, https: and mailto: links, and shows any other as its text', () => {
    const answer = render('[run](javascript:alert(1)), [data](data:text/html,hi), [file](./notes.md) and [mail](mailto:a@b.io)');
    expect([...answer.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual(['mailto:a@b.io']);
    expect(answer.textContent).toBe('run, data, file and mail');
    expect(safeHref('JavaScript:alert(1)')).toBeUndefined();
    expect(safeHref('https://microquant.io')).toBe('https://microquant.io');
  });

  it('shows raw HTML as its text, and runs or loads none of it', () => {
    const answer = render('A <b onmouseover="alert(1)">bold</b> &amp; plain word.\n\n<div><img src="x" onerror="alert(1)">Hi <script>alert(1)</script></div>');
    expect(answer.querySelector('b, img, script, [onmouseover], [onerror]')).toBeNull();
    expect([...answer.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['A bold & plain word.', 'Hi alert(1)']);
  });

  it('keeps headings, code and the text of an answer', () => {
    const answer = render('## Steps\n\nRun `fit` first.\n\n```python\nx = 1 < 2\n```');
    expect(answer.querySelector('h2')?.textContent).toBe('Steps');
    expect(answer.querySelector('p code')?.textContent).toBe('fit');
    expect(answer.querySelector('pre code')?.textContent).toBe('x = 1 < 2');
  });

  it('keeps a "<" before a letter and what follows it, decodes character references in text, and shows code as written', () => {
    const answer = render(
      [
        'Keep rows where `df[df.price<limit]` only, as a<b &amp; x<y says.',
        '',
        '- price<limit',
        '- `a &amp; b`',
        '',
        '| test | code |',
        '|---|---|',
        '| x<y | `p<q` |',
      ].join('\n')
    );
    expect(answer.querySelector('p')?.textContent).toBe('Keep rows where df[df.price<limit] only, as a<b & x<y says.');
    expect(answer.querySelector('p code')?.textContent).toBe('df[df.price<limit]');
    expect([...answer.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['price<limit', 'a &amp; b']);
    expect([...answer.querySelectorAll('tbody td')].map((cell) => cell.textContent)).toEqual(['x<y', 'p<q']);
  });
});
