import type { GridItemHTMLElement, GridStackNode } from 'gridstack';

/**
 * What a widget drags as: a copy of its content in a box of the grid item's size, which
 * gridstack appends to the body and moves with the pointer. The copy keeps what `cloneNode` loses,
 * so it shows the widget as it was when picked up:
 * - its place in the item, inside the grid's margins, so a table lays its columns out as before;
 * - each canvas's pixels, where ECharts, Lightweight Charts and other charts draw;
 * - each scroller's scroll, where a virtualised table or grid draws only the rows in view.
 *
 * The helper also stands for the item as gridstack's node: a grid the pointer enters reads the
 * dragged node from the helper, while it keeps the node it moves into itself on the item, so
 * the helper reads and writes the item's. Without it, a widget dragged over another grid (another
 * panel, or the place for a new one) stays in its own.
 */
export function dragHelper(
  item: HTMLElement,
  content: HTMLElement
): HTMLElement {
  const copy = content.cloneNode(true) as HTMLElement;
  const [itemBox, contentBox] = [
    item.getBoundingClientRect(),
    content.getBoundingClientRect(),
  ];
  Object.assign(copy.style, {
    position: 'absolute',
    top: `${contentBox.top - itemBox.top}px`,
    left: `${contentBox.left - itemBox.left}px`,
    width: `${contentBox.width}px`,
    height: `${contentBox.height}px`,
    margin: '0',
  });
  const helper = document.createElement('div');
  helper.className = 'grid-stack-drag-helper';
  helper.append(copy);
  Object.defineProperty(helper, 'gridstackNode', {
    configurable: true,
    get: () => (item as GridItemHTMLElement).gridstackNode,
    set: (node: GridStackNode | undefined) => {
      (item as GridItemHTMLElement).gridstackNode = node;
    },
  });
  startTracking(item, helper);

  const canvases = copy.querySelectorAll('canvas');
  content.querySelectorAll('canvas').forEach((canvas, i) => {
    const copied = canvases[i];
    if (!copied || canvas.width === 0 || canvas.height === 0) {
      return;
    }
    copied.width = canvas.width;
    copied.height = canvas.height;
    try {
      copied.getContext('2d')?.drawImage(canvas, 0, 0);
    } catch {
      // a canvas whose context is lost: the copy stays blank
    }
  });

  // A scroll applies only to an element in the document, so the helper goes in now, where
  // gridstack would append it
  document.body.append(helper);
  const elements = copy.querySelectorAll('*');
  content.querySelectorAll('*').forEach((element, i) => {
    const copied = elements[i];
    if (copied && (element.scrollTop !== 0 || element.scrollLeft !== 0)) {
      copied.scrollTop = element.scrollTop;
      copied.scrollLeft = element.scrollLeft;
    }
  });
  return helper;
}

/** The class on the page while a widget drags or resizes, which the grids' styles follow */
export const GRID_MOVING_CLASS = 'grid-moving';

const DROP_MS = 200;

// The dragged item and where its helper's content last was, until its drop
let dragged:
  | {
      item: HTMLElement;
      left?: number;
      top?: number;
      track: () => void;
    }
  | undefined;

// Keeps where the helper is as the pointer moves it, after gridstack has, since gridstack takes
// the helper's position off it before its dragstop
function startTracking(item: HTMLElement, helper: HTMLElement) {
  stopTracking();
  const copy = helper.firstElementChild as HTMLElement;
  const track = () => {
    if (dragged && helper.style.left && helper.style.top) {
      dragged.left =
        parseFloat(helper.style.left) + parseFloat(copy.style.left);
      dragged.top = parseFloat(helper.style.top) + parseFloat(copy.style.top);
    }
  };
  dragged = { item, track };
  window.addEventListener('mousemove', track, { passive: true });
  window.addEventListener('touchmove', track, { passive: true });
}

function stopTracking() {
  if (dragged) {
    window.removeEventListener('mousemove', dragged.track);
    window.removeEventListener('touchmove', dragged.track);
  }
}

/**
 * Glides a dropped widget from where its helper was into its cell: a FLIP of its content,
 * once the grid has placed it, unless the user prefers reduced motion. The item stays above the
 * others meanwhile. Called on gridstack's dragstop, before it places the item.
 */
export function settleDrop(item: HTMLElement) {
  stopTracking();
  const { left, top } = dragged?.item === item ? dragged : {};
  dragged = undefined;
  if (
    left === undefined ||
    top === undefined ||
    Number.isNaN(left) ||
    Number.isNaN(top) ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  item.classList.add('gsi-dropping');
  requestAnimationFrame(() => {
    const content = item.querySelector<HTMLElement>(
      ':scope > .grid-stack-item-content'
    );
    const to = content?.getBoundingClientRect();
    const [dx, dy] = to ? [left - to.left, top - to.top] : [0, 0];
    if (!content || !item.isConnected || Math.hypot(dx, dy) < 1) {
      item.classList.remove('gsi-dropping');
      return;
    }
    content
      .animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: DROP_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
      )
      .finished.catch(() => undefined)
      .finally(() => item.classList.remove('gsi-dropping'));
  });
}
