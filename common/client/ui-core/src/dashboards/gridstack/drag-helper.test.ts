// @vitest-environment jsdom
// The drag helper of a grid's widget, where jsdom has no layout, canvas or scroll: the
// boxes, the canvases' contexts and the scrolls are stubbed
import type { GridItemHTMLElement } from 'gridstack';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { dragHelper, settleDrop } from './drag-helper.ts';

// A grid item at (100, 200), 300 by 200, with its content inside the grid's 5 px margins
function gridItem(inner: string): [HTMLElement, HTMLElement] {
  const item = document.createElement('div');
  item.className = 'grid-stack-item';
  item.innerHTML = `<div class="grid-stack-item-content">${inner}</div>`;
  const content = item.firstElementChild as HTMLElement;
  vi.spyOn(item, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(100, 200, 300, 200)
  );
  vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(105, 205, 290, 190)
  );
  document.body.append(item);
  return [item, content];
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('dragHelper', () => {
  test('puts a copy of the content where it is in the item, at its size, in the body', () => {
    const [item, content] = gridItem('<p>Title</p>');
    const helper = dragHelper(item, content);
    expect(helper.parentElement).toBe(document.body);
    expect(helper.className).toBe('grid-stack-drag-helper');
    const copy = helper.firstElementChild as HTMLElement;
    expect(copy).not.toBe(content);
    expect(copy.className).toBe('grid-stack-item-content');
    expect(copy.textContent).toBe('Title');
    expect(copy.style).toMatchObject({
      position: 'absolute',
      top: '5px',
      left: '5px',
      width: '290px',
      height: '190px',
    });
  });

  test("draws each canvas's pixels into its copy, at its size", () => {
    const [item, content] = gridItem(
      '<canvas width="580" height="380"></canvas><canvas width="0" height="0"></canvas>'
    );
    const drawImage = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    const helper = dragHelper(item, content);
    const [canvas, empty] = content.querySelectorAll('canvas');
    const [copied, copiedEmpty] = helper.querySelectorAll('canvas');
    expect([copied!.width, copied!.height]).toEqual([580, 380]);
    expect(getContext.mock.contexts).toEqual([copied]);
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(canvas, 0, 0);
    expect(empty).not.toBe(copiedEmpty);
  });

  test('keeps the copy blank when a canvas cannot be drawn', () => {
    const [item, content] = gridItem(
      '<canvas width="10" height="10"></canvas>'
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {
        throw new DOMException('lost', 'InvalidStateError');
      },
    } as unknown as CanvasRenderingContext2D);
    expect(() => dragHelper(item, content)).not.toThrow();
  });

  test('scrolls each scroller of the copy as its original is scrolled', () => {
    const [item, content] = gridItem(
      '<div class="viewport"><table><tbody><tr><td>1</td></tr></tbody></table></div><div class="other"></div>'
    );
    const viewport = content.querySelector('.viewport')!;
    Object.defineProperties(viewport, {
      scrollTop: { value: 150 },
      scrollLeft: { value: 40 },
    });
    const top = vi.spyOn(Element.prototype, 'scrollTop', 'set');
    const left = vi.spyOn(Element.prototype, 'scrollLeft', 'set');
    const helper = dragHelper(item, content);
    const copied = helper.querySelector('.viewport');
    expect(top.mock.contexts).toEqual([copied]);
    expect(top).toHaveBeenCalledWith(150);
    expect(left.mock.contexts).toEqual([copied]);
    expect(left).toHaveBeenCalledWith(40);
  });

  test("reads and writes the item's gridstack node, as the grid the pointer enters does", () => {
    const [item, content] = gridItem('<p>Title</p>');
    const node = { id: '9', x: 0, y: 4, w: 7, h: 4 };
    (item as GridItemHTMLElement).gridstackNode = node;
    const helper = dragHelper(item, content) as GridItemHTMLElement;
    expect(helper.gridstackNode).toBe(node);
    // The grid entered moves a copy of the node into itself, on the item
    const moved = { ...node, x: 2, y: 0 };
    (item as GridItemHTMLElement).gridstackNode = moved;
    expect(helper.gridstackNode).toBe(moved);
    // and back, when the pointer leaves it again
    helper.gridstackNode = node;
    expect((item as GridItemHTMLElement).gridstackNode).toBe(node);
  });

  describe('settleDrop', () => {
    // Gridstack moves the helper with the pointer, and takes its position off it before dragstop
    function dragTo(helper: HTMLElement, left: number, top: number) {
      Object.assign(helper.style, { left: `${left}px`, top: `${top}px` });
      window.dispatchEvent(new MouseEvent('mousemove'));
      Object.assign(helper.style, { left: '', top: '' });
    }
    function animatable(content: HTMLElement) {
      const animate = vi.fn(() => ({ finished: Promise.resolve() }));
      Object.assign(content, { animate });
      return animate;
    }

    test('glides the content from where the helper was let go into its cell', async () => {
      const [item, content] = gridItem('');
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
        frame(0);
        return 0;
      });
      const animate = animatable(content);
      dragTo(dragHelper(item, content), 400, 600);
      settleDrop(item);
      // from (405, 605), the copy's place in the helper, to the content's (105, 205)
      expect(animate).toHaveBeenCalledExactlyOnceWith(
        [{ transform: 'translate(300px, 400px)' }, { transform: 'none' }],
        expect.objectContaining({ duration: 200 })
      );
      expect(item.classList).toContain('gsi-dropping');
      await vi.waitFor(() =>
        expect(item.classList).not.toContain('gsi-dropping')
      );
    });

    test('drops it at once with reduced motion, or when it was never moved', () => {
      const [item, content] = gridItem('');
      const animate = animatable(content);
      const frame = vi.spyOn(window, 'requestAnimationFrame');
      dragHelper(item, content);
      settleDrop(item);
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      dragTo(dragHelper(item, content), 400, 600);
      settleDrop(item);
      expect(frame).not.toHaveBeenCalled();
      expect(animate).not.toHaveBeenCalled();
      expect(item.classList).not.toContain('gsi-dropping');
    });
  });
});
