import { formatLocale, numberFormat } from '@microquant/model/core/i18n/locale';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { isEqual } from 'lodash-es';

/** Whether a y axis's options, from a chart's config, set its labels' formatter or format. */
function setsLabelFormat(axis: unknown): boolean {
  const labels =
    typeof axis === 'object' && axis !== null && 'labels' in axis
      ? axis.labels
      : undefined;
  return (
    typeof labels === 'object' &&
    labels !== null &&
    (('formatter' in labels && labels.formatter !== undefined) ||
      ('format' in labels && labels.format !== undefined))
  );
}

/**
 * Whether a chart's config, as the user wrote it, sets its labels' formatter or format on its y
 * axis, or on any of its y axes.
 */
export function configYAxisHasFormatterOrFormat(config: {
  yAxis?: unknown;
}): boolean {
  const { yAxis } = config;
  return Array.isArray(yAxis)
    ? yAxis.some(setsLabelFormat)
    : setsLabelFormat(yAxis);
}

// The axes' number formats in a locale: as a number is below a thousand, and abbreviated above
let axisFormats: { locale: string; plain: Intl.NumberFormat; compact: Intl.NumberFormat } | undefined;

/**
 * A number as the charts' axes label it, in the chosen formats: in English 1.5K, 1.23M and
 * 2.5B, in German 1.500, 1,23 Mio. and 2,5 Mrd., and below a thousand, as it is, 0.5 or 0,5.
 */
export function abbreviateNumber(num: number): string {
  if (!Number.isFinite(num)) return `${num}`;
  const locale = formatLocale();
  if (axisFormats?.locale !== locale)
    axisFormats = {
      locale,
      plain: numberFormat({ maximumFractionDigits: 20 }),
      compact: numberFormat({ notation: 'compact', maximumFractionDigits: 2, useGrouping: true }),
    };
  // Not -0
  return (Math.abs(num) < 1000 ? axisFormats.plain : axisFormats.compact).format(num || 0);
}

// The charts' number formats in a locale: at most four decimals from 1 up, four significant digits
// below, so that 0.000123 keeps its digits, and below a millionth, in scientific notation
let formats:
  | {
      locale: string;
      large: Intl.NumberFormat;
      small: Intl.NumberFormat;
      tiny: Intl.NumberFormat;
    }
  | undefined;

/**
 * A number as the charts' tooltips and labels show it, in the chosen locale's grouping and
 * decimal signs: 3,365,551.01 for a sum that left 3365551.0100000002, 1,200 for an integer and
 * 0.000123 for a small one.
 */
export function formatChartNumber(value: number): string {
  if (!Number.isFinite(value)) return `${value}`;
  const locale = formatLocale();
  if (formats?.locale !== locale)
    formats = {
      locale,
      large: numberFormat({ maximumFractionDigits: 4 }),
      small: numberFormat({ maximumSignificantDigits: 4 }),
      tiny: numberFormat({
        notation: 'scientific',
        maximumSignificantDigits: 4,
      }),
    };
  const size = Math.abs(value);
  const format =
    size >= 1
      ? formats.large
      : size >= 1e-6 || size == 0
        ? formats.small
        : formats.tiny;
  // Not -0
  return format.format(value || 0);
}

/** A value as the charts show it: a number as formatChartNumber writes it, else as text. */
export function formatChartValue(value: unknown): string {
  return typeof value == 'number' ? formatChartNumber(value) : `${value ?? ''}`;
}

/**
 * An ECharts tooltip's `valueFormatter`: its values as formatChartValue writes them, alone or in an
 * array, as a box plot's or a candle's, and a missing one as ECharts', a dash.
 */
export function formatTooltipValue(value: unknown): string | string[] {
  const one = (item: unknown) => (item == null ? '-' : formatChartValue(item));
  return Array.isArray(value) ? value.map(one) : one(value);
}

/**
 * The point of a time series chart nearest a click: the nearest timestamp to `x` of any series,
 * and of the series with a point there, the one whose value is nearest `y(series)`, the click's
 * height on that series' axis. Undefined when no series has a point.
 */
export function nearestPoint(
  series: readonly { data: readonly (readonly number[])[] }[],
  x: number,
  y: (series: number) => number | undefined
): { series: number; timestamp: number } | undefined {
  let timestamp: number | undefined;
  for (const { data } of series) {
    for (const point of data) {
      const t = point[0]!;
      if (
        timestamp === undefined ||
        Math.abs(t - x) < Math.abs(timestamp - x)
      ) {
        timestamp = t;
      }
    }
  }
  if (timestamp === undefined) return undefined;
  let nearest: { series: number; distance: number } | undefined;
  series.forEach(({ data }, index) => {
    const point = data.find((p) => p[0] === timestamp);
    if (point === undefined) return;
    const at = y(index);
    const distance = at === undefined ? Infinity : Math.abs(point[1]! - at);
    if (nearest === undefined || distance < nearest.distance) {
      nearest = { series: index, distance };
    }
  });
  return { series: nearest!.series, timestamp };
}

/** A heatmap's color bar's bound, to two decimals, in the chosen formats: 0.25, or in German 0,25. */
export function colorBarBound(value: number): string {
  return numberFormat({ maximumFractionDigits: 2 }).format(value);
}

/**
 * The times a chart's range output holds, first to last, in milliseconds: the range it was zoomed
 * to, which a chart drawn anew, such as after a reload, zooms to again. None for an empty range.
 */
export function rangeOfSelection(
  selected: TableType | null | undefined
): [number, number] | undefined {
  let first = Infinity;
  let last = -Infinity;
  for (const value of selected?.find((col) => col.name == 'timestamp')
    ?.values ?? []) {
    const time = value instanceof Date ? value.getTime() : NaN;
    if (!Number.isFinite(time)) continue;
    first = Math.min(first, time);
    last = Math.max(last, time);
  }
  return first <= last ? [first, last] : undefined;
}

/**
 * Whether an output a chart would send holds the same columns and values as the one it holds,
 * whatever else their columns carry, as an output read back from a saved dagboard may: a chart
 * sends its range again from new data only where it changed, so drawing the same data starts no
 * run. An output that holds no value, as a saved dagboard's empty one reads back as null, is never
 * the same.
 */
export function sameValues(
  sent: TableType,
  held: TableType | null | undefined
): boolean {
  return (
    held != undefined &&
    sent.length === held.length &&
    sent.every(
      (col, i) =>
        col.name === held[i]!.name && isEqual(col.values, held[i]!.values)
    )
  );
}
