import { t } from '@microquant/model/core/i18n/locale';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useLocalStorage } from '@mantine/hooks';

import {
  boundsOf,
  visibleRect,
  type Point,
  type Rect,
  type Viewport,
} from './geometry.ts';
import classes from './graph-view.module.css';

const MINIMAP_WIDTH = 160;
export const MINIMAP_HEIGHT = 100;
/** The room around what the map shows, in its own pixels */
const OFFSET = 5;

/** Where each viewer's browser keeps whether the minimap shows, with the graph's other settings */
export const MINIMAP_KEY = 'dagboard-graph-minimap';

/** Whether the minimap shows where the view offers it: hidden until the viewer shows it */
export function useMinimapShown() {
  return useLocalStorage<boolean>({
    key: MINIMAP_KEY,
    defaultValue: false,
    getInitialValueInEffect: false,
  });
}

interface MinimapBox {
  id: string;
  rect: Rect;
  /** Its fill, a CSS colour */
  color: string;
}

interface MinimapProps {
  boxes: MinimapBox[];
  /** The pane's size, whose view the map shows */
  width: number;
  height: number;
  getViewport: () => Viewport;
  /** Calls the listener with each viewport, as the view moves, until the returned call */
  subscribe: (listener: (viewport: Viewport) => void) => () => void;
  /** Moves the view by `delta` of the flow, as a drag on the map does */
  onPan: (delta: Point) => void;
}

/**
 * The graph's minimap, as React Flow's: a small map of the boxes, with what the view shows
 * clear and outlined, and the rest under a veil, which a drag on it moves. It draws what the view
 * shows on each move without React, as the view does. It's on the theme's surface, in light and
 * dark.
 */
export default function Minimap({
  boxes,
  width,
  height,
  getViewport,
  subscribe,
  onPan,
}: MinimapProps) {
  const svg = useRef<SVGSVGElement>(null);
  const veil = useRef<SVGPathElement>(null);
  const outline = useRef<SVGPathElement>(null);
  // The flow's units in one of the map's pixels
  const scale = useRef(1);
  const drag = useRef<{ pointerId: number; x: number; y: number }>(undefined);
  const bounds = useMemo(() => boundsOf(boxes.map((box) => box.rect)), [boxes]);

  useLayoutEffect(() => {
    // As React Flow's MiniMap draws it: the boxes and the view, at the scale that fits both
    const draw = (viewport: Viewport) => {
      const view = visibleRect(viewport, width, height);
      const all = boxes.length > 0 ? boundsOf([bounds, view]) : view;
      const viewScale =
        Math.max(all.width / MINIMAP_WIDTH, all.height / MINIMAP_HEIGHT) || 1;
      const offset = OFFSET * viewScale;
      const x = all.x - (viewScale * MINIMAP_WIDTH - all.width) / 2 - offset;
      const y = all.y - (viewScale * MINIMAP_HEIGHT - all.height) / 2 - offset;
      const w = viewScale * MINIMAP_WIDTH + 2 * offset;
      const h = viewScale * MINIMAP_HEIGHT + 2 * offset;
      scale.current = w / MINIMAP_WIDTH;
      const shown = `M${view.x},${view.y}h${view.width}v${view.height}h${-view.width}z`;
      svg.current?.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
      veil.current?.setAttribute(
        'd',
        `M${x - offset},${y - offset}h${w + 2 * offset}v${h + 2 * offset}h${-w - 2 * offset}z ${shown}`
      );
      outline.current?.setAttribute('d', shown);
    };
    draw(getViewport());
    return subscribe(draw);
  }, [boxes, bounds, width, height, getViewport, subscribe]);

  return (
    <svg
      ref={svg}
      className={classes.minimap}
      width={MINIMAP_WIDTH}
      height={MINIMAP_HEIGHT}
      role="img"
      aria-label={t('Mini map')}
      data-tour="graph-view-minimap"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        drag.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
      }}
      onPointerMove={(event) => {
        const from = drag.current;
        if (from?.pointerId !== event.pointerId) {
          return;
        }
        drag.current = { ...from, x: event.clientX, y: event.clientY };
        onPan({
          x: (event.clientX - from.x) * scale.current,
          y: (event.clientY - from.y) * scale.current,
        });
      }}
      onPointerUp={() => (drag.current = undefined)}
      onPointerCancel={() => (drag.current = undefined)}
    >
      {boxes.map((box) => (
        <rect
          key={box.id}
          x={box.rect.x}
          y={box.rect.y}
          width={box.rect.width}
          height={box.rect.height}
          rx={5}
          // A style, which takes a CSS variable, as a kind's colour is
          style={{ fill: box.color }}
        />
      ))}
      <path
        ref={veil}
        className={classes.veil}
        fillRule="evenodd"
        pointerEvents="none"
      />
      <path
        ref={outline}
        className={classes.shown}
        fill="none"
        pointerEvents="none"
      />
    </svg>
  );
}
