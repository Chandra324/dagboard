// @vitest-environment jsdom
// The branded loader: one markup and one set of styles, which a page's splash and React's
// BrandLoader both draw, with no script, and the splash's helpers that let a pending screen take
// it over where its loop is, and an edition's symbol, which a narrow box draws instead.
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BrandLoader } from './BrandLoader.tsx';
import {
  brandLoaderCss,
  brandLoaderSvg,
  brandSplashHtml,
  COMPACT_BELOW_PX,
  LOOP_MS,
  removeSplash,
  splashPhase,
  SPLASH_ID,
  type BrandMark,
} from './brand-loader.ts';

// A small wordmark: a bar in the ink, and one in the accent
const MARK: BrandMark = {
  name: 'Bricks',
  width: 112,
  height: 56,
  strokeWidth: 5,
  paths: [{ d: 'M4 30H60' }, { d: 'M70 30H108', accent: true }],
  colors: {
    light: { background: '#ffffff', ink: '#111111', accent: '#008080', run: '#ff8800', idle: '#cccccc' },
    dark: { background: '#000000', ink: '#eeeeee', accent: '#00cccc', run: '#ffaa44', idle: '#333333' },
  },
};

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
});

describe('the loader', () => {
  it('draws the wordmark over a DAG of four nodes, as the snapshot has them', () => {
    expect(brandSplashHtml(MARK)).toMatchSnapshot();
    expect(brandLoaderCss(MARK)).toMatchSnapshot();
  });

  it('centres the DAG under the wordmark, inside its view box, and names what loads', () => {
    document.body.innerHTML = brandLoaderSvg(MARK);
    const svg = document.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Loading Bricks');
    expect([...svg.querySelectorAll('.mq-brand-ink, .mq-brand-accent')].map((path) => path.getAttribute('class'))).toEqual(['mq-brand-ink', 'mq-brand-accent']);
    const [left, , viewWidth, viewHeight] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    const nodes = [...svg.querySelectorAll('circle')].map((node) => ({
      x: Number(node.getAttribute('cx')),
      y: Number(node.getAttribute('cy')),
      r: Number(node.getAttribute('r')),
      step: node.getAttribute('class'),
    }));
    // One node, then two, then one, left to right
    expect(nodes.map(({ step }) => step)).toEqual(['mq-brand-node mq-brand-step0', 'mq-brand-node mq-brand-step1', 'mq-brand-node mq-brand-step1', 'mq-brand-node mq-brand-step2']);
    expect((nodes[0]!.x + nodes[3]!.x) / 2).toBe(MARK.width / 2);
    expect(nodes.every(({ y, r }) => y - r > MARK.height && y + r < viewHeight)).toBe(true);
    // The wordmark is narrower than the DAG, so the view box widens to it, about the same centre
    expect(nodes.every(({ x, r }) => x - r > left && x + r < left + viewWidth)).toBe(true);
    expect(left + viewWidth / 2).toBe(MARK.width / 2);
    // Each edge has a pulse along it, which starts with the node it leaves
    expect(svg.querySelectorAll('.mq-brand-edge')).toHaveLength(4);
    expect([...svg.querySelectorAll('.mq-brand-pulse')].map((pulse) => pulse.getAttribute('class')!.split(' ')[1])).toEqual([
      'mq-brand-step0', 'mq-brand-step0', 'mq-brand-step1', 'mq-brand-step1',
    ]);
  });

  it('has no script, so a page can draw it before any loads, within a CSP that allows none inline', () => {
    const html = brandSplashHtml(MARK) + brandLoaderCss(MARK);
    expect(html).not.toMatch(/<script|\son\w+=|javascript:/i);
  });

  it('starts each part a loop early, so nothing waits before it runs, and a phase moves them on', () => {
    const delays = [...brandLoaderCss(MARK).matchAll(/animation-delay:calc\(var\(--mq-brand-phase, 0ms\) \+ (-?\d+)ms\)/g)].map(([, ms]) => Number(ms));
    expect(delays).toEqual([-1200, -1080, -900, -780, -600, -480]);
    expect(delays.every((ms) => ms <= 0 && ms > -LOOP_MS - 1)).toBe(true);
  });

  it('follows the system scheme until the app sets its own, and holds still with reduced motion', () => {
    const css = brandLoaderCss(MARK);
    expect(css).toContain('@media (prefers-color-scheme: dark){.mq-brand-screen,.mq-brand-box{--mq-brand-background:#000000;');
    expect(css).toContain(":root[data-mantine-color-scheme='light'] :is(.mq-brand-screen,.mq-brand-box){--mq-brand-background:#ffffff;");
    expect(css).toContain(":root[data-mantine-color-scheme='dark'] :is(.mq-brand-screen,.mq-brand-box){--mq-brand-background:#000000;");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\{\.mq-brand-node,\.mq-brand-pulse\{animation:none\}.*\.mq-brand-dag\{animation:mq-brand-fade /);
  });
});

describe("the loader's compact form, with a symbol", () => {
  // A wide wordmark, as dagboard.ai's is, and a square symbol: a bar in the ink, and a dot in the accent
  const WIDE: BrandMark = { ...MARK, width: 281, symbol: { width: 40, height: 40, paths: [{ d: 'M4 20H24' }, { d: 'M34 20h0', accent: true }] } };

  const svgs = () => {
    document.body.innerHTML = brandLoaderSvg(WIDE);
    return [...document.querySelectorAll('svg')];
  };

  it('follows the wordmark with a second SVG, the symbol in its place over the DAG, its accent in the colour of a node that runs', () => {
    const [wide, compact] = svgs() as [SVGSVGElement, SVGSVGElement];
    expect(document.querySelectorAll('svg')).toHaveLength(2);
    expect(wide.getAttribute('class')).toBe('mq-brand-loader mq-brand-wide');
    expect(compact.getAttribute('class')).toBe('mq-brand-loader mq-brand-compact');
    expect([wide, compact].map((svg) => svg.getAttribute('aria-label'))).toEqual(['Loading Bricks', 'Loading Bricks']);
    // The first is the loader without a symbol, but its class
    const alone = brandLoaderSvg({ ...WIDE, symbol: undefined });
    expect(brandLoaderSvg(WIDE).startsWith(alone.replace('class="mq-brand-loader"', 'class="mq-brand-loader mq-brand-wide"'))).toBe(true);
    expect([...compact.querySelectorAll('.mq-brand-ink, .mq-brand-running')].map((path) => [path.getAttribute('class'), path.getAttribute('d')])).toEqual([
      ['mq-brand-ink', 'M4 20H24'],
      ['mq-brand-running', 'M34 20h0'],
    ]);
    expect(compact.querySelector('.mq-brand-accent')).toBeNull();
    expect(compact.querySelector('g')!.getAttribute('stroke-width')).toBe(String(WIDE.strokeWidth));
  });

  it("centres the DAG under the symbol, in the wordmark's units, as wide as the DAG", () => {
    const [wide, compact] = svgs() as [SVGSVGElement, SVGSVGElement];
    const nodes = (svg: SVGSVGElement) =>
      [...svg.querySelectorAll('circle')].map((node) => ({ x: Number(node.getAttribute('cx')), y: Number(node.getAttribute('cy')), r: Number(node.getAttribute('r')) }));
    const [left, , width, height] = compact.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    const shown = nodes(compact);
    expect((shown[0]!.x + shown[3]!.x) / 2).toBe(20);
    expect(left + width / 2).toBe(20);
    expect(shown.every(({ x, y, r }) => y - r > 40 && y + r < height && x - r > left && x + r < left + width)).toBe(true);
    // The same DAG as the wordmark's, moved under the symbol
    const dx = shown[0]!.x - nodes(wide)[0]!.x;
    const dy = shown[0]!.y - nodes(wide)[0]!.y;
    expect(nodes(wide).map(({ x, y, r }) => ({ x: x + dx, y: y + dy, r }))).toEqual(shown);
  });

  it('shows the wordmark, and the symbol instead once its box is narrower than the threshold, at most as large as the wordmark draws the DAG', () => {
    const css = brandLoaderCss(WIDE);
    expect(css).toContain('.mq-brand-box{container-type:inline-size}.mq-brand-compact{display:none}');
    // The DAG is 118 units wide, so the widest box's 220 px over the wordmark's 281 draw it at 92 px
    expect(css).toContain(`@container (width < ${COMPACT_BELOW_PX}px){.mq-brand-wide{display:none}.mq-brand-compact{display:block;width:min(100%,92px)}}`);
    expect(css).toContain('.mq-brand-running{stroke:var(--mq-brand-run)}');
    expect(css.indexOf('.mq-brand-compact{display:none}')).toBeGreaterThan(css.indexOf('.mq-brand-loader{display:block'));
  });

  it("leaves a mark without one as it was: one SVG, and no container", () => {
    expect(brandLoaderSvg(MARK).match(/<svg /g)).toHaveLength(1);
    expect(brandLoaderSvg(MARK)).toContain('<svg class="mq-brand-loader" ');
    expect(brandLoaderCss(MARK)).not.toMatch(/container|mq-brand-compact|mq-brand-running/);
  });
});

describe('the splash', () => {
  it("gives how far into its loop it is, from its animations' time, and nothing when the page has none", () => {
    expect(splashPhase()).toBeUndefined();
    document.body.innerHTML = brandSplashHtml(MARK);
    // jsdom runs no animations
    expect(splashPhase()).toBe(0);
    const splash = document.getElementById(SPLASH_ID)!;
    splash.getAnimations = () => [{ currentTime: null }, { currentTime: 3 * LOOP_MS + 250.4 }] as unknown as Animation[];
    expect(splashPhase()).toBe(250);
  });

  it('goes once removed, and removing it again does nothing', () => {
    document.body.innerHTML = `${brandSplashHtml(MARK)}<div id="root"></div>`;
    removeSplash();
    expect(document.getElementById(SPLASH_ID)).toBeNull();
    removeSplash();
    expect(document.body.innerHTML).toBe('<div id="root"></div>');
  });
});

describe('BrandLoader', () => {
  const render = (node: ReactNode) => {
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root!.render(node));
    return container;
  };

  it("draws the splash's markup, after the appear delay, from the start of its loop", () => {
    const container = render(<BrandLoader mark={MARK} />);
    const box = container.querySelector('.mq-brand-box') as HTMLElement;
    expect(box.className).toBe('mq-brand-box mq-brand-delayed');
    expect(box.style.getPropertyValue('--mq-brand-phase')).toBe('0ms');
    const splash = document.createElement('div');
    splash.innerHTML = brandLoaderSvg(MARK);
    expect(box.innerHTML).toBe(splash.innerHTML);
    expect(container.querySelector('style')!.textContent).toBe(brandLoaderCss(MARK));
  });

  it('shows at once, where the splash it takes over is in its loop', () => {
    const container = render(<BrandLoader mark={MARK} immediate phase={250} />);
    const box = container.querySelector('.mq-brand-box') as HTMLElement;
    expect(box.className).toBe('mq-brand-box');
    expect(box.style.getPropertyValue('--mq-brand-phase')).toBe('-250ms');
  });
});
