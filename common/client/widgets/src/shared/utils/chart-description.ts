// What a screen reader says of a chart of series over time on ECharts, after Highcharts'
// accessibility module: its kind, its series, the range of time their data covers, and each
// series' values. It is in the chosen language, with its times in the chosen formats and time
// zone, as the chart's axis and tooltips show them, and its numbers in the chosen formats.

import { dateTimeFormat, formatDate, numberFormat, t } from '@microquant/model/core/i18n/locale';

// A time as the description gives it, in the chosen formats and time zone: 03/10/2025, 20:00:00
const timeOf = (timestamp: number) => formatDate(timestamp, true);

// A day, a midnight in UTC, as the description gives it, in the chosen formats: 03/10/2025, the
// day it is in any time zone, as the chart's axis and tooltips show it
const dayOf = (timestamp: number) =>
  dateTimeFormat({ year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' }).format(timestamp);

// A value as the description gives it, in the chosen formats: 1,234.5
const valueOf = (value: number) =>
  numberFormat({ maximumSignificantDigits: 6 }).format(value);

/** The kinds of chart that describeTimeSeries names. */
type DescribedKind = 'bar' | 'fan' | 'line' | 'scatter' | 'stock';

/** A series of the chart: its name, and its points of a time and a value. */
interface DescribedSeries {
  name: string;
  data: readonly (readonly number[])[];
}

// The description's first sentence: the chart's kind, and its series, by name
function headingOf(kind: DescribedKind, count: number, names: string): string {
  switch (kind) {
    case 'bar':
      return t('Bar chart with {count, plural, one {# series} other {# series}}: {names}.', { count, names });
    case 'fan':
      return t('Fan chart with {count, plural, one {# series} other {# series}}: {names}.', { count, names });
    case 'line':
      return t('Line chart with {count, plural, one {# line} other {# lines}}: {names}.', { count, names });
    case 'scatter':
      return t('Scatter chart with {count, plural, one {# series} other {# series}}: {names}.', { count, names });
    case 'stock':
      return t('Stock chart with {count, plural, one {# series} other {# series}}: {names}.', { count, names });
  }
}

// The description of a chart with no points
function noDataOf(kind: DescribedKind): string {
  switch (kind) {
    case 'bar':
      return t('Bar chart with no data.');
    case 'fan':
      return t('Fan chart with no data.');
    case 'line':
      return t('Line chart with no data.');
    case 'scatter':
      return t('Scatter chart with no data.');
    case 'stock':
      return t('Stock chart with no data.');
  }
}

// What the description says of a series' values: how many, their range, and the last
function describeValues({ name, data }: DescribedSeries): string {
  const values = data
    .map(([, value]) => value)
    .filter((value): value is number => Number.isFinite(value));
  if (!values.length) return t('{name}: no values.', { name });
  const least = values.reduce((min, value) => Math.min(min, value));
  const most = values.reduce((max, value) => Math.max(max, value));
  return t('{name}: {count, plural, one {# value} other {# values}}, from {least} to {most}, the last {last}.', {
    name,
    count: values.length,
    least: valueOf(least),
    most: valueOf(most),
    last: valueOf(values.at(-1)!),
  });
}

/** The description of a chart of `kind`, such as a bar chart, with these series. */
export function describeTimeSeries(
  kind: DescribedKind,
  series: readonly DescribedSeries[]
): string {
  const times = series.flatMap(({ data }) => data.map(([time]) => time!));
  if (!times.length) return noDataOf(kind);
  const names = series.map(({ name }) => name).join(', ');
  const first = times.reduce((min, time) => Math.min(min, time));
  const last = times.reduce((max, time) => Math.max(max, time));
  // A chart of days, which draws them in UTC, writes them as days
  const write = times.every((time) => time % 86_400_000 == 0) ? dayOf : timeOf;
  return [
    headingOf(kind, series.length, names),
    t('Data ranges from {first} to {last}.', { first: write(first), last: write(last) }),
    ...series.map(describeValues),
  ].join(' ');
}
