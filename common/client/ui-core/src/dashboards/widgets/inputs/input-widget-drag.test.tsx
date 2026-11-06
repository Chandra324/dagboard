// @vitest-environment jsdom
// An input widget's drag carries its id under its own type, which text fields don't take, and a
// drop target only takes, and highlights for, a drag of that type while Edit is on.
import { act, type DragEvent } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { INPUT_WIDGET_DRAG, startInputWidgetDrag, useInputWidgetDrop } from './input-widget-drag.ts';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

/** A drag's data, as jsdom has no DataTransfer. */
function transfer(data: Record<string, string>) {
  return {
    data,
    dropEffect: 'none',
    effectAllowed: 'all',
    get types() {
      return Object.keys(this.data);
    },
    getData(type: string) {
      return this.data[type] ?? '';
    },
    setData(type: string, value: string) {
      this.data[type] = value;
    },
  };
}

/** Fires drag event `type` at `target` with `dataTransfer`: resolves to whether it was cancelled. */
function fire(target: Element, type: string, dataTransfer: ReturnType<typeof transfer>): boolean {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  let cancelled = false;
  act(() => {
    cancelled = !target.dispatchEvent(event);
  });
  return cancelled;
}

function Target({ enabled, drop }: { enabled: boolean; drop: (id: number) => void }) {
  const { over, handlers } = useInputWidgetDrop(enabled, drop);
  return <div data-over={over} {...handlers} />;
}

function render(enabled: boolean, drop = vi.fn()): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<Target enabled={enabled} drop={drop} />));
  return container.firstElementChild as HTMLElement;
}

describe("an input widget's drag", () => {
  it('carries the id under its own type, and no plain text', () => {
    const data = transfer({});
    startInputWidgetDrag({ dataTransfer: data } as unknown as DragEvent, 3);
    expect(data.data).toEqual({ [INPUT_WIDGET_DRAG]: '3' });
  });

  it('is taken and highlighted in Edit mode', () => {
    const drop = vi.fn();
    const target = render(true, drop);
    const data = transfer({ [INPUT_WIDGET_DRAG]: '3' });
    fire(target, 'dragenter', data);
    expect(target.dataset.over).toBe('true');
    expect(fire(target, 'dragover', data)).toBe(true);
    expect(fire(target, 'drop', data)).toBe(true);
    expect(drop).toHaveBeenCalledWith(3);
    expect(target.dataset.over).toBe('false');
  });

  it('is neither taken nor highlighted outside Edit mode', () => {
    const drop = vi.fn();
    const target = render(false, drop);
    const data = transfer({ [INPUT_WIDGET_DRAG]: '3' });
    fire(target, 'dragenter', data);
    expect(target.dataset.over).toBe('false');
    expect(fire(target, 'dragover', data)).toBe(false);
    fire(target, 'drop', data);
    expect(drop).not.toHaveBeenCalled();
  });

  it('leaves files and text alone, the old plain-text id included', () => {
    const drop = vi.fn();
    const target = render(true, drop);
    for (const data of [transfer({ Files: '' }), transfer({ 'text/plain': 'input-widget-3' })]) {
      fire(target, 'dragenter', data);
      expect(target.dataset.over).toBe('false');
      expect(fire(target, 'dragover', data)).toBe(false);
      expect(fire(target, 'drop', data)).toBe(false);
    }
    expect(drop).not.toHaveBeenCalled();
  });
});
