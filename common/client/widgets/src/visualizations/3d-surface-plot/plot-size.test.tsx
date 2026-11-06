// @vitest-environment jsdom
// jsdom provides the browser globals that React reads; it lays nothing out, so the test gives the
// element its size and calls the resize observer itself.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fitChartsToContainers } from '../../shared/report-layout.ts';
import { useElementSize, type PlotSize } from './plot-size.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The observers made, with what they observe, which the test calls as the browser would
let observers: { callback: () => void; targets: Element[] }[] = [];
const disconnect = vi.fn();

let root: Root;
let host: HTMLDivElement;
// The size each render gave, and the element the ref holds
let sizes: (PlotSize | undefined)[];
let element: HTMLDivElement | null;

function Sized() {
  const [ref, size] = useElementSize();
  sizes.push(size);
  return <div ref={ref} />;
}

// Gives the element a size, as a layout would
function layOut(width: number, height: number) {
  Object.defineProperty(element!, 'clientWidth', {
    configurable: true,
    value: width,
  });
  Object.defineProperty(element!, 'clientHeight', {
    configurable: true,
    value: height,
  });
}

beforeEach(() => {
  observers = [];
  sizes = [];
  disconnect.mockClear();
  globalThis.ResizeObserver = vi.fn(function (
    this: unknown,
    callback: () => void
  ) {
    const observer = { callback, targets: [] as Element[] };
    observers.push(observer);
    return {
      observe: (target: Element) => observer.targets.push(target),
      unobserve: vi.fn(),
      disconnect,
    };
  }) as unknown as typeof ResizeObserver;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Sized />));
  element = host.firstElementChild as HTMLDivElement;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('useElementSize', () => {
  it('has no size while the element has none, as a hidden card', () => {
    expect(sizes.at(-1)).toBeUndefined();
    expect(observers).toHaveLength(1);
    expect(observers[0]!.targets).toEqual([element]);
  });

  it("follows the element's size when it changes without the window's", () => {
    layOut(300, 200);
    act(() => observers[0]!.callback());
    expect(sizes.at(-1)).toEqual({ width: 300, height: 200 });

    // The card is resized in edit mode, or a side panel opens
    layOut(600, 400);
    act(() => observers[0]!.callback());
    expect(sizes.at(-1)).toEqual({ width: 600, height: 400 });
  });

  it('keeps its size while the element is hidden', () => {
    layOut(300, 200);
    act(() => observers[0]!.callback());
    layOut(0, 0);
    act(() => observers[0]!.callback());
    expect(sizes.at(-1)).toEqual({ width: 300, height: 200 });
  });

  it('measures again when a report or a print fits the charts', () => {
    layOut(500, 250);
    act(() => fitChartsToContainers());
    expect(sizes.at(-1)).toEqual({ width: 500, height: 250 });
  });

  it('stops observing, and fitting, once unmounted', () => {
    act(() => root.unmount());
    expect(disconnect).toHaveBeenCalled();
    const renders = sizes.length;
    layOut(500, 250);
    fitChartsToContainers();
    expect(sizes).toHaveLength(renders);
    // afterEach unmounts again
    root = createRoot(document.createElement('div'));
  });
});
