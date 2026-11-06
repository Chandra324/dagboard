// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and DOMPurify read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MarkdownVizWidgetProps } from './config.ts';
import MarkdownWidget from './widget.tsx';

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
});

// Draws the widget with this Markdown, and gives what it shows
function draw(value: string | null): HTMLElement {
  act(() =>
    root.render(
      <MantineProvider>
        <MarkdownWidget
          label=""
          disabled={false}
          required={false}
          settings={{ CSS: '' } as MarkdownVizWidgetProps['settings']}
          inputs={{ '': value as string }}
          outputs={{}}
          onWidgetUpdate={() => {}}
        />
      </MantineProvider>
    )
  );
  return container.querySelector('[data-testid="markdown"]')!;
}

const MARKDOWN = `# Title

| a | b |
|---|---|
| 1 | 2 |

![chart](https://example.com/x.png)

See [docs](https://example.com).
`;

describe('MarkdownWidget', () => {
  it('shows a table with its header, rows and cells', () => {
    const shown = draw(MARKDOWN);
    expect(shown.querySelector('h1')!.textContent).toBe('Title');
    const table = shown.querySelector('table')!;
    expect(
      [...table.querySelectorAll('thead th')].map((th) => th.textContent)
    ).toEqual(['a', 'b']);
    expect(
      [...table.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].map((td) => td.textContent)
      )
    ).toEqual([['1', '2']]);
  });

  it('shows an image, with its alt text', () => {
    const image = draw(MARKDOWN).querySelector('img')!;
    expect(image.getAttribute('src')).toBe('https://example.com/x.png');
    expect(image.getAttribute('alt')).toBe('chart');
  });

  it('keeps the aspect ratio of an image sized by its width and height', () => {
    const images = [
      ...draw(
        '<img src="a.png" width="2000" height="1000">' +
          '<img src="b.png" width="20" height="10" style="height: 30px">' +
          '<img src="c.png" height="50">'
      ).querySelectorAll('img'),
    ];
    // its height follows the width the card leaves it
    expect(images[0]!.style.height).toBe('auto');
    // a height of its own style, or one with no width, stays as written
    expect(images[1]!.style.height).toBe('30px');
    expect(images[2]!.style.height).toBe('');
    expect(images[2]!.getAttribute('height')).toBe('50');
  });

  it('opens links in a new tab', () => {
    const link = draw(MARKDOWN).querySelector('a')!;
    expect(link.textContent).toBe('docs');
    expect(link.getAttribute('href')).toBe('https://example.com');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('sanitizes the HTML', () => {
    const shown = draw(
      'Hi <script>bad()</script><img src="x" onerror="bad()"> [x](javascript:bad())'
    );
    expect(shown.querySelector('script')).toBeNull();
    expect(shown.querySelector('img')!.getAttribute('onerror')).toBeNull();
    expect(shown.querySelector('a')?.getAttribute('href') ?? '').not.toMatch(
      /javascript/
    );
  });

  it('keeps its style elements and forms out of the page', () => {
    const shown = draw(
      'Hello\n\n<style>body { display: none }</style>\n\n' +
        '<form action="https://elsewhere.example/x" method="post">' +
        '<input name="key"><textarea></textarea><select><option>a</option></select>' +
        '<button>Send</button></form>'
    );
    expect(shown.textContent).toContain('Hello');
    expect(
      shown.querySelector('style, form, input, textarea, select, button')
    ).toBeNull();
  });

  it("shows a task list's checkboxes, which can't be changed", () => {
    const boxes = [
      ...draw('- [x] done\n- [ ] to do').querySelectorAll('input'),
    ];
    expect(boxes.map((box) => box.type)).toEqual(['checkbox', 'checkbox']);
    expect(boxes.map((box) => box.checked)).toEqual([true, false]);
    expect(boxes.every((box) => box.disabled)).toBe(true);
  });

  it("gives each block of text its own text's direction, as Arabic or Hebrew need", () => {
    const shown = draw(
      '# تقرير\n\nالمبيعات ارتفعت.\n\n- بند\n\n| a |\n|---|\n| 1 |\n\nEnglish.'
    );
    const blocks = [...shown.querySelectorAll('h1, p, li, th, td')];
    expect(blocks.map((block) => block.tagName)).toEqual([
      'H1',
      'P',
      'LI',
      'TH',
      'TD',
      'P',
    ]);
    expect(blocks.map((block) => block.getAttribute('dir'))).toEqual([
      'auto',
      'auto',
      'auto',
      'auto',
      'auto',
      'auto',
    ]);
  });

  it('shows the new value after another run, and nothing when it is missing', () => {
    expect(draw('# First').textContent!.trim()).toBe('First');
    expect(draw('# Second').textContent!.trim()).toBe('Second');
    expect(draw(null).textContent).toBe('');
  });
});
