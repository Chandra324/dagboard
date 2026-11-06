import { t } from '@microquant/model/core/i18n/locale';
import { memo } from 'react';

// The size of a table cell's sparkline, and its plot's margin above and below
const WIDTH = 120;
const HEIGHT = 20;
const MARGIN = 2;
const TOP = MARGIN;
const BOTTOM = HEIGHT - MARGIN;

// The colors and sizes Highcharts drew the sparklines with, before they were plain SVG. Those
// for a white row have a color for a dark one too, from the dark scheme's theme
const DEFAULT_COLOR = '#2caffe';
const NEGATIVE_BAR_COLOR = { light: '#910000', dark: 'var(--mantine-color-red-5)' };
const BAR_BORDER_COLOR = 'silver';
const BAR_RADIUS = 3;
const AXIS_COLOR = { light: '#333333', dark: 'var(--mantine-color-dark-1)' };
const ZERO_LINE_COLOR = { light: '#e6e6e6', dark: 'var(--mantine-color-dark-4)' };

/**
 * A fill or a stroke in the color scheme's color: the light one as the attribute, and both in a
 * style, which wins where the browser has CSS, as the page's scheme picks with `light-dark()`.
 */
const schemed = (
  property: 'fill' | 'stroke',
  color: { light: string; dark: string }
) => ({
  [property]: color.light,
  style: { [property]: `light-dark(${color.light}, ${color.dark})` },
});
// The x axis's padding on each side, as a share of the values' range
const PADDING = 0.01;

/**
 * The values of a cell's serialized array: a number for each element, or null where an element
 * isn't one. A blank cell, such as a missing element's, or one that isn't JSON has none.
 */
export function sparklineValues(data: string): (number | null)[] {
  if (data.trim() === '') {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(data);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map((value) =>
      typeof value === 'number' && Number.isFinite(value) ? value : null
    );
  } catch {
    console.error(`Invalid JSON for sparkline data`);
    return [];
  }
}

/**
 * The lowest and the highest of the values that are numbers: Infinity and -Infinity when there are
 * none. Not Math.min(...values), which runs out of stack on a long series.
 */
export function sparklineRange(values: (number | null)[]): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value !== null) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return [min, max];
}

// To two decimals, which keeps a long table's markup short
const r = (value: number) => Math.round(value * 100) / 100;

// A line 1 pixel wide at y, on the pixel, so that it's sharp
const crisp = (y: number) => Math.floor(y) + 0.5;

/** The SVG path of a polyline through `points`. */
const pathOf = (points: [number, number][]): string =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)} ${r(y)}`).join(' ');

/**
 * The SVG path of a bar `width` wide, centered on `x`, from `zero` to `y`, with its end at `y`
 * rounded.
 */
function barPath(x: number, width: number, zero: number, y: number): string {
  const left = x - width / 2;
  const right = x + width / 2;
  const rx = Math.min(BAR_RADIUS, width / 2);
  const ry = Math.min(BAR_RADIUS, Math.abs(zero - y));
  // Toward the end, which is up for a value above zero and down for one below it
  const end = y <= zero ? ry : -ry;
  const sweep = y <= zero ? 1 : 0;
  return [
    `M${r(left)} ${r(zero)}`,
    `L${r(left)} ${r(y + end)}`,
    `A${r(rx)} ${r(ry)} 0 0 ${sweep} ${r(left + rx)} ${r(y)}`,
    `L${r(right - rx)} ${r(y)}`,
    `A${r(rx)} ${r(ry)} 0 0 ${sweep} ${r(right)} ${r(y + end)}`,
    `L${r(right)} ${r(zero)} Z`,
  ].join(' ');
}

/**
 * A serialized number array, "[1, 2, 3]", drawn as a line over its area or as bars, as Highcharts'
 * sparklines drew it: from the values' lowest to their highest, the area and the bars from zero,
 * a bar below zero in dark red, and a line at zero where it's in range. It's plain SVG, so it
 * prints as vectors. Each value shows on hover over its slot.
 */
const CustomSparkline = ({
  data,
  variant,
  color = DEFAULT_COLOR,
}: {
  data: string;
  variant: 'sparkline' | 'sparkbar';
  /** The line's, the area's and the bars' color */
  color?: string;
}) => {
  const values = sparklineValues(data);
  const present = values.filter((value) => value !== null);
  const n = values.length;
  const [min, max] = sparklineRange(present);
  // Equal values sit in the middle, as in Highcharts
  const yOf = (value: number) =>
    max === min
      ? (TOP + BOTTOM) / 2
      : TOP + ((max - value) / (max - min)) * (BOTTOM - TOP);
  // The area and the bars start from zero, or from the plot's edge nearer to it
  const zero =
    max === min
      ? min > 0
        ? BOTTOM
        : min < 0
          ? TOP
          : yOf(0)
      : Math.min(Math.max(yOf(0), TOP), BOTTOM);
  // A value's slot, in pixels: a line's points are on the slots' edges, and the bars in their
  // middle
  const bars = variant === 'sparkbar';
  const padding = PADDING * Math.max(n - 1, 0);
  const slot = WIDTH / Math.max((bars ? n : n - 1) + 2 * padding, 1);
  const xOf = (i: number) =>
    bars
      ? (i + 0.5 + padding) * slot
      : n === 1
        ? WIDTH / 2
        : (i + padding) * slot;

  let marks;
  if (bars) {
    // As wide as Highcharts' columns, with a border where they're far enough apart
    const border = slot < 2 ? 0 : 1;
    const width = Math.ceil(Math.max(slot * 0.48, 1 + 2 * border));
    marks = values.map((value, i) =>
      value === null ? null : (
        <path
          key={i}
          d={barPath(xOf(i), width, zero, yOf(value))}
          {...(value < 0 ? schemed('fill', NEGATIVE_BAR_COLOR) : { fill: color })}
          stroke={border ? BAR_BORDER_COLOR : 'none'}
          strokeWidth={border}
        />
      )
    );
  } else {
    // A missing value breaks the line and its area
    const segments: [number, number][][] = [];
    let segment: [number, number][] = [];
    values.forEach((value, i) => {
      if (value === null) {
        segment = [];
        return;
      }
      if (segment.length === 0) {
        segments.push(segment);
      }
      segment.push([xOf(i), yOf(value)]);
    });
    // A dot on each value, where they're far enough apart
    const dots = n === 1 || slot >= 2;
    marks = (
      <>
        {segments.map((points, i) => (
          <g key={i}>
            <path
              d={`${pathOf(points)} L${r(points[points.length - 1]![0])} ${r(zero)} L${r(points[0]![0])} ${r(zero)} Z`}
              fill={color}
              fillOpacity={0.25}
            />
            <path
              d={pathOf(points)}
              fill="none"
              stroke={color}
              strokeWidth={1}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        ))}
        {dots &&
          values.map((value, i) =>
            value === null ? null : (
              <circle
                key={i}
                cx={r(xOf(i))}
                cy={r(yOf(value))}
                r={1}
                fill={color}
              />
            )
          )}
      </>
    );
  }

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={
        present.length === 0
          ? t('No values')
          : t('{count, plural, one {# value} other {# values}}, from {min} to {max}', {
              count: n,
              min,
              max,
            })
      }
      style={{ display: 'block', overflow: 'visible' }}
    >
      {present.length > 0 && (
        <>
          {min <= 0 && max >= 0 && (
            <path
              d={`M0 ${crisp(zero)} L${WIDTH} ${crisp(zero)}`}
              {...schemed('stroke', ZERO_LINE_COLOR)}
              strokeWidth={1}
            />
          )}
          {marks}
          <path
            d={`M0 ${crisp(BOTTOM)} L${WIDTH} ${crisp(BOTTOM)}`}
            {...schemed('stroke', AXIS_COLOR)}
            strokeWidth={1}
          />
          {values.map((value, i) =>
            value === null ? null : (
              <rect
                key={i}
                x={r(Math.max(xOf(i) - slot / 2, 0))}
                y={0}
                width={r(
                  Math.min(xOf(i) + slot / 2, WIDTH) -
                    Math.max(xOf(i) - slot / 2, 0)
                )}
                height={HEIGHT}
                fill="transparent"
              >
                <title>{String(value)}</title>
              </rect>
            )
          )}
        </>
      )}
    </svg>
  );
};

export default memo(CustomSparkline);
