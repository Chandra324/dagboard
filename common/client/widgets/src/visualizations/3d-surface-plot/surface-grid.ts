import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { numberSeparators, t } from '@microquant/model/core/i18n/locale';
import { wallTime } from '@microquant/model/core/utils/date-utils';
import { RenderingError } from '@microquant/model/dashboards/types/RenderingError';

type Axis = string | number | boolean | Date;

// What Plotly is given: a date or time as the text Plotly reads as it stands
type PlotAxis = string | number | boolean;

type SurfaceGrid = {
  x: PlotAxis[];
  y: PlotAxis[];
  // Plotly's layout: a row per Y value, a column per X value
  z: (number | null)[][];
  zName: string;
};

// The same date or number is one grid line however many times it appears
const keyOf = (value: unknown) =>
  value instanceof Date ? value.getTime() : value;

// The distinct values of an index column, ascending when they are numbers or
// dates, otherwise in the order they first appear
function axisValues(values: unknown[]): Axis[] {
  const seen = new Map<unknown, Axis>();
  for (const value of values) {
    if (value === null || value === undefined) continue;
    if (value instanceof Date && Number.isNaN(value.getTime())) continue;
    const key = keyOf(value);
    if (!seen.has(key)) seen.set(key, value as Axis);
  }
  const axis = [...seen.values()];
  if (axis.every((v) => typeof v === 'number' || v instanceof Date)) {
    axis.sort((a, b) => Number(keyOf(a)) - Number(keyOf(b)));
  }
  return axis;
}

function column(series: AnyColumnType[], name: string, axis: string) {
  const found = series.find((col) => col.name === name);
  if (!found) {
    throw new RenderingError(
      t('{axis} axis column "{name}" not found in the series.', { axis, name })
    );
  }
  return found;
}

/**
 * An axis value as Plotly is to show it. Plotly reads a Date by its fields in the browser's time
 * zone, but takes a `YYYY-MM-DD HH:MM:SS` text as the wall-clock time it names. So a date column's
 * day, which starts at midnight in UTC, is its `YYYY-MM-DD`, the same day in every time zone; and
 * any other time is its wall-clock time in the time zone chosen in the app's settings, or the
 * browser's where that is "Automatic", as the other charts draw it.
 */
export function plotAxisValue(value: Axis, type: string): PlotAxis {
  if (!(value instanceof Date)) return value;
  if (type === 'date') return value.toISOString().slice(0, 10);
  return new Date(wallTime(value)).toISOString().slice(0, 23).replace('T', ' ');
}

/**
 * Plotly's `layout.separators`, its decimal then its group separator, in the number format chosen
 * in the app's settings; or undefined, Plotly's own `.,`, while numbers keep English's formats.
 */
export function plotSeparators(): string | undefined {
  const separators = numberSeparators();
  return separators && separators.decimal + separators.group;
}

// Lays the series out as Plotly's surface reads it: each Z value is placed by
// its own X and Y, so the index can run in any order, and a point the series
// doesn't have is a gap
export function surfaceGrid(
  series: AnyColumnType[],
  xName: string,
  yName: string
): SurfaceGrid {
  const xColumn = column(series, xName, 'X');
  const yColumn = column(series, yName, 'Y');
  const xCol = xColumn.values as unknown[];
  const yCol = yColumn.values as unknown[];
  const zCol = series.find((col) => !col.isIndex);
  const zValues = (zCol?.values ?? []) as (number | null)[];

  const x = axisValues(xCol);
  const y = axisValues(yCol);
  const xIndex = new Map(x.map((v, i) => [keyOf(v), i]));
  const yIndex = new Map(y.map((v, i) => [keyOf(v), i]));

  const z: (number | null)[][] = y.map(() => x.map(() => null));
  for (let i = 0; i < zValues.length; i++) {
    const xi = xIndex.get(keyOf(xCol[i]));
    const yi = yIndex.get(keyOf(yCol[i]));
    if (xi === undefined || yi === undefined) continue;
    z[yi]![xi] = zValues[i] ?? null;
  }

  return {
    x: x.map((v) => plotAxisValue(v, xColumn.type)),
    y: y.map((v) => plotAxisValue(v, yColumn.type)),
    z,
    zName: zCol?.name ?? '',
  };
}
