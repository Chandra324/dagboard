// @vitest-environment jsdom
// A widget's error in its card: the message keeps whole lines, and in a short card the
// brick's line goes first, then the message's extra lines, while the links stay. jsdom lays nothing
// out, so the card's and its parts' heights are set here, as a browser would measure them.
import { forwardRef } from 'react';
import type { WidgetNodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DefaultAppearance } from '../../core/appearance/Appearance.types.ts';
import { renderWithAppearance } from '../../core/appearance/render-with-appearance.tsx';
import { WidgetComponent } from './WidgetComponent.tsx';

const MESSAGE =
  'routing: the stops have 182 parcels, more than 2 vans of 80 carry; add vans or capacity.';
const BRICK = 'microquant/examples/routing.plan';

vi.mock('../providers/DagboardProvider/DagboardProvider.tsx', () => ({
  useDagboardContext: (selector: (state: unknown) => unknown) =>
    selector({ isRootDagboard: true, inspect: () => {} }),
}));
vi.mock('../edit-mode/useIsLayoutMode.ts', () => ({
  useIsLayoutMode: () => false,
}));
vi.mock('./widgetRegistry.ts', () => ({
  useWidgetRegistry: () => ({
    get: () => ({ config: { kind: 'visualization' }, Component: () => null }),
  }),
}));
// The input the failed brick got no value from, if any
let emptyInput: string | undefined;
vi.mock('./failed-brick.ts', async (actual) => ({
  ...(await actual<object>()),
  useFailedBrick: () => ({
    nodeId: 5,
    name: BRICK,
    error: { code: 'ERROR', msg: MESSAGE },
    emptyInput,
  }),
  useClearSelection: () => () => {},
}));
// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

const DEFAULTS: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition Studio',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

// The heights a browser measures: jsdom gives each text a 19.2 px line, 1.2 times its 16 px font
const LINE = 19.2;
const ICON = 24;
let cardHeight = 0;
let messageLines = 2;

/** The part of the widget's error that `element` is, by where it is in the card. */
function partOf(element: HTMLElement): 'card' | 'icon' | 'message' | 'links' | null {
  if (element.dataset.tour === 'widget-error') return 'card';
  if (element.parentElement?.dataset.tour !== 'widget-error') return null;
  if (element.textContent === MESSAGE) return 'message';
  if (element.textContent?.includes('Show details and logs')) return 'links';
  return element === element.parentElement.firstElementChild ? 'icon' : null;
}

const descriptors = ['clientHeight', 'offsetHeight', 'scrollHeight'].map(
  (name) =>
    [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const
);

beforeEach(() => {
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  const height = (element: HTMLElement) =>
    ({
      card: cardHeight,
      icon: ICON,
      message: messageLines * LINE,
      links: LINE,
    })[partOf(element) ?? 'card'] ?? 0;
  for (const name of ['clientHeight', 'offsetHeight', 'scrollHeight']) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return partOf(this) === null ? 0 : height(this);
      },
    });
  }
});

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
  emptyInput = undefined;
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
});

const WIDGET = {
  type: 'vizWidget',
  subType: 'float-output',
  settings: [],
  inputs: [],
  outputs: [],
} as unknown as WidgetNodeType;

/** The widget's error in a card `height` px tall: the message's lines, and whether the brick's line and the links show. */
async function errorIn(height: number, lines = 2) {
  cardHeight = height;
  messageLines = lines;
  const rendered = await renderWithAppearance(
    <WidgetComponent
      widget={WIDGET}
      nodeId={12}
      values={null}
      error={{ code: 'PARENT_ERROR', msg: 'parent failed' }}
    />,
    { defaults: DEFAULTS }
  );
  unmount = rendered.unmount;
  const card = rendered.container.querySelector<HTMLElement>(
    '[data-tour="widget-error"]'
  )!;
  const paragraphs = [...card.querySelectorAll<HTMLElement>(':scope > p')];
  const brick = paragraphs.find((p) => p.textContent?.includes(BRICK));
  return {
    lines: Number(
      paragraphs.find((p) => p.textContent === MESSAGE)?.dataset.lines
    ),
    brick: brick !== undefined && brick.style.display !== 'none',
    links: card.textContent?.includes('Show details and logs'),
    title: card.title,
  };
}

describe("a widget's error in its card", () => {
  it('shows the whole message and the brick in a tall card', async () => {
    expect(await errorIn(300)).toEqual({
      lines: 2,
      brick: true,
      links: true,
      title: `Logic Brick "${BRICK}" failed: ${MESSAGE}`,
    });
  });

  it("drops the brick's line first, keeping the message whole, in a short card", async () => {
    // 24 + 4 + 4 + 19.2 for the icon and the links leaves 48.8 of 100: two lines, not the brick's
    expect(await errorIn(100)).toMatchObject({ lines: 2, brick: false, links: true });
  });

  it("then the message's extra lines, and keeps the links", async () => {
    expect(await errorIn(80)).toMatchObject({ lines: 1, brick: false, links: true });
  });

  it('clamps a long message to three lines', async () => {
    expect(await errorIn(400, 5)).toMatchObject({ lines: 3, brick: true });
  });

  it('asks to fill in the input that the brick got no value from, in place of its error', async () => {
    emptyInput = 'Period';
    const { title, links } = await errorIn(300);
    expect(title).toBe(`Logic Brick "${BRICK}" failed: Fill in Period to see this.`);
    expect(links).toBe(true);
  });

  it('breaks a word too long for the card, such as a URL, in its message and the brick', async () => {
    await errorIn(300);
    const card = document.querySelector('[data-tour="widget-error"]')!;
    const lines = [...card.querySelectorAll<HTMLElement>(':scope > p')];
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line.style.overflowWrap).toBe('anywhere');
  });

  it('leaves its links out of a PDF, and keeps the message and the brick', async () => {
    await errorIn(300);
    const card = document.querySelector('[data-tour="widget-error"]')!;
    const links = [...card.querySelectorAll('button')];
    expect(links.map((link) => link.textContent)).toContain('Show details and logs');
    for (const link of links) {
      expect(link.closest('.report-screen-only')).not.toBeNull();
    }
    for (const line of card.querySelectorAll(':scope > p')) {
      expect(line.closest('.report-screen-only')).toBeNull();
    }
  });
});
