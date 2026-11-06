// What our own graph view measures of boxes that draw at their own sizes, as the editor's do: their
// sizes, and where their handles are, which they mark with `data-handle-type` and
// `data-handle-slot`.
import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

import type { Viewport } from './geometry.ts';
import { useLatest } from './useLatest.ts';
import type { BoxMeasure, ViewBox } from './view-types.ts';

interface BoxMeasuresOptions {
  /** The layer whose `data-box-place` elements hold the boxes */
  layer: RefObject<HTMLDivElement | null>;
  boxes: ViewBox[];
  byId: ReadonlyMap<string, ViewBox>;
  getViewport: () => Viewport;
  /** Takes the measures, by box id, as they change: the view measures only where it's given */
  onMeasure?: (measured: ReadonlyMap<string, BoxMeasure>) => void;
}

/**
 * Measures the boxes as they render, and as their sizes change, once their fonts and icons load,
 * and reports the measures as they change. The ref it returns holds the latest, by box id.
 */
export function useBoxMeasures(
  options: BoxMeasuresOptions
): RefObject<Map<string, BoxMeasure>> {
  const { layer, boxes } = options;
  const latest = useLatest(options);
  const measured = useRef(new Map<string, BoxMeasure>());
  const observer = useRef<ResizeObserver>(undefined);
  const measuring = options.onMeasure !== undefined;

  const measure = useCallback(
    (elements: Iterable<HTMLElement>) => {
      const { onMeasure: report, byId: shown, getViewport } = latest.current;
      if (!report) {
        return;
      }
      let changed = false;
      for (const element of elements) {
        const id = element.dataset.boxPlace;
        const next = id === undefined ? undefined : measureBox(element, getViewport().zoom);
        if (id !== undefined && next && !sameMeasure(measured.current.get(id), next)) {
          measured.current.set(id, next);
          changed = true;
        }
      }
      for (const id of measured.current.keys()) {
        if (!shown.has(id)) {
          measured.current.delete(id);
          changed = true;
        }
      }
      if (changed) {
        report(new Map(measured.current));
      }
    },
    [latest]
  );

  // The boxes measured again as their sizes change
  useLayoutEffect(() => {
    if (!measuring || typeof ResizeObserver === 'undefined') {
      return;
    }
    const resized = new ResizeObserver((entries) =>
      measure(entries.map((entry) => entry.target as HTMLElement))
    );
    observer.current = resized;
    return () => {
      resized.disconnect();
      observer.current = undefined;
    };
  }, [measuring, measure]);

  // The boxes measured as they render
  useLayoutEffect(() => {
    if (!measuring || !layer.current) {
      return;
    }
    const places = [
      ...layer.current.querySelectorAll<HTMLElement>('[data-box-place]'),
    ];
    places.forEach((place) => observer.current?.observe(place));
    measure(places);
  }, [measuring, measure, layer, boxes]);

  return measured;
}

/** A box's size, and its handles' places from its top left, in the flow, which `zoom` scales */
function measureBox(element: HTMLElement, zoom: number): BoxMeasure | undefined {
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  // Not laid out, as in a pane that doesn't show
  if (!width || !height) {
    return undefined;
  }
  const origin = element.getBoundingClientRect();
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    width,
    height,
    handles: [
      ...element.querySelectorAll<HTMLElement>('[data-handle-type]'),
    ].map((handle) => {
      const rect = handle.getBoundingClientRect();
      // A wire leaves an output's dot at its right, and meets an input's at its left
      const type = handle.dataset.handleType === 'target' ? 'target' : 'source';
      return {
        slot: handle.dataset.handleSlot ?? '',
        type,
        x: round(((type === 'source' ? rect.right : rect.left) - origin.left) / zoom),
        y: round(((rect.top + rect.bottom) / 2 - origin.top) / zoom),
      };
    }),
  };
}

/** Whether two of a box's measures are the same, to half a pixel */
function sameMeasure(a: BoxMeasure | undefined, b: BoxMeasure): boolean {
  const near = (x: number, y: number) => Math.abs(x - y) < 0.5;
  return (
    a !== undefined &&
    a.width === b.width &&
    a.height === b.height &&
    a.handles.length === b.handles.length &&
    a.handles.every(
      (handle, index) =>
        handle.slot === b.handles[index]!.slot &&
        handle.type === b.handles[index]!.type &&
        near(handle.x, b.handles[index]!.x) &&
        near(handle.y, b.handles[index]!.y)
    )
  );
}
