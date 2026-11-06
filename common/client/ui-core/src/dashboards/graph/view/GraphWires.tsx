// Our own graph view's wires, drawn in SVG under its boxes: each with its run state and arrowhead,
// and the wire being drawn by hand.
import { t } from '@microquant/model/core/i18n/locale';
import { memo, useId, type KeyboardEvent as ReactKeyboardEvent } from 'react';

import {
  WIRE_STATE_LABELS,
  wireLook,
  type WireState,
} from '../wire-state.ts';
import type { Rect } from './geometry.ts';
import classes from './graph-view.module.css';
import type { DrawnWire, ViewWire } from './view-types.ts';
import { wirePath } from './wires.ts';

/** The room around the wires' drawing, past the boxes, for their curves and arrowheads */
const WIRES_MARGIN = 200;
const STATES = Object.keys(WIRE_STATE_LABELS) as WireState[];

interface GraphWiresProps {
  wires: ViewWire[];
  /** Where the boxes are, which the drawing covers */
  bounds: Rect;
  /** The selected wire's id */
  selected: string | undefined;
  /** Whether the wires take the focus, and the one that Tab reaches */
  focusable: boolean;
  tabStop: string | undefined;
  /** The wire being drawn by hand */
  connection: DrawnWire | undefined;
  onClick: (wire: ViewWire) => void;
  onKeyDown: (wire: ViewWire, event: ReactKeyboardEvent<SVGGElement>) => void;
  onFocus: (wire: ViewWire) => void;
}

/** The wires' drawing, which covers the boxes, and the room around them for their curves */
export default function GraphWires({
  wires,
  bounds,
  selected,
  focusable,
  tabStop,
  connection,
  onClick,
  onKeyDown,
  onFocus,
}: GraphWiresProps) {
  // The wires' arrowheads, one for each state, whose ids are this view's
  const markers = `graph-view${useId().replace(/:/g, '')}`;
  const drawing = {
    x: bounds.x - WIRES_MARGIN,
    y: bounds.y - WIRES_MARGIN,
    width: bounds.width + 2 * WIRES_MARGIN,
    height: bounds.height + 2 * WIRES_MARGIN,
  };
  return (
    <svg
      className={classes.wires}
      style={{ left: drawing.x, top: drawing.y }}
      width={drawing.width}
      height={drawing.height}
      viewBox={`${drawing.x} ${drawing.y} ${drawing.width} ${drawing.height}`}
      aria-hidden={wires.length === 0 || undefined}
    >
      <defs>
        {STATES.map((state) => (
          <marker
            key={state}
            id={`${markers}-${state}`}
            viewBox="0 0 10 10"
            refX={9}
            refY={5}
            markerWidth={10}
            markerHeight={10}
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path d="M0,1 L9,5 L0,9 z" fill={wireLook(state).style.stroke} />
          </marker>
        ))}
      </defs>
      {wires.map((wire) => (
        <Wire
          key={wire.id}
          wire={wire}
          marker={`url(#${markers}-${wire.state})`}
          selected={wire.id === selected}
          tabIndex={focusable ? (wire.id === tabStop ? 0 : -1) : undefined}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
        />
      ))}
      {connection && (
        <path
          className={classes.connection}
          d={
            connection.start.type === 'source'
              ? wirePath(connection.from, connection.to)
              : wirePath(connection.to, connection.from)
          }
          fill="none"
          data-tour="graph-view-connection"
        />
      )}
    </svg>
  );
}

/**
 * A wire, with its state in its tooltip, its label and `data-wire-state`, not by colour only, and
 * wider and lit while it's selected. With a `tabIndex`, it's a button that takes the focus, named
 * by what it connects.
 */
const Wire = memo(function Wire({
  wire,
  marker,
  selected,
  tabIndex,
  onClick,
  onKeyDown,
  onFocus,
}: {
  wire: ViewWire;
  marker: string;
  selected: boolean;
  tabIndex?: number;
  onClick?: (wire: ViewWire) => void;
  onKeyDown?: (wire: ViewWire, event: ReactKeyboardEvent<SVGGElement>) => void;
  onFocus?: (wire: ViewWire) => void;
}) {
  const path = wirePath(wire.from, wire.to);
  const look = wireLook(wire.state);
  const label = WIRE_STATE_LABELS[wire.state];
  const name = wire.label;
  return (
    <g
      className={classes.wire}
      data-wire-id={wire.id}
      data-selected={selected || undefined}
      role={tabIndex === undefined ? undefined : 'button'}
      tabIndex={tabIndex}
      aria-label={
        name === undefined
          ? selected
            ? t('{label} wire, selected', { label })
            : t('{label} wire', { label })
          : selected
            ? t('Wire {name}: {label}, selected', { name, label })
            : t('Wire {name}: {label}', { name, label })
      }
      onClick={() => onClick?.(wire)}
      onKeyDown={onKeyDown && ((event) => onKeyDown(wire, event))}
      onFocus={onFocus && (() => onFocus(wire))}
    >
      <title>{label}</title>
      <path
        d={path}
        fill="none"
        className={look.animated ? classes.moving : undefined}
        style={
          selected
            ? { ...look.style, strokeWidth: look.style.strokeWidth + 1 }
            : look.style
        }
        markerEnd={marker}
        data-wire-state={wire.state}
      />
      <path d={path} fill="none" stroke="transparent" strokeWidth={20} />
    </g>
  );
});
