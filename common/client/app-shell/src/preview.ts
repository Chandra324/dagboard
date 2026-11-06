// A dagboard's picture: its first chart, drawn small and without text from the values its
// widget was given, so that a card shows it without computing the dagboard. The single-user app's
// samples' build draws each sample's from its snapshot (@microquant/samples' pack.ts), and the app
// each dagboard's when it's saved after a compute (home/previews.ts). It draws lines, candles, bars,
// a heatmap's cells, a sunburst's or a pie's rings and a regression chart's points, in the app's
// chart colours, which read on a light and a dark tile; a dagboard whose charts are none of
// these, or have no values, has no picture.

import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import type { DagboardJson, VisualizationWidgetJson } from '@microquant/contracts/shared/dagboard';
import type { ArrayJson, DataFrameJson, DimensionJson, SeriesJson, ValueJson } from '@microquant/contracts/shared/wire_types';

/** What a picture shows. */
export type PreviewChart = 'lines' | 'candles' | 'bars' | 'heatmap' | 'rings' | 'points';

export interface Preview {
  chart: PreviewChart;
  /** An SVG of 240 × 100 with no background, so the card's tile shows through. */
  svg: string;
}

/** The size the pictures are drawn at, and their margins. */
const PREVIEW_WIDTH = 240;
const PREVIEW_HEIGHT = 100;
const PAD_X = 8;
const PAD_Y = 10;

const LINE_COLORS = ['#2F8F94', '#D9822B', '#5D7CC4'];
const RING_COLORS = ['#1F7A7F', '#5FB3B7', '#E5A04A'];
const UP = '#2F8F94';
const DOWN = '#D9822B';
const CELL = '#1F7A7F';

const MAX_LINES = 3;
const MAX_POINTS = 60;
const MAX_CANDLES = 30;
const MAX_BARS = 16;
const HISTOGRAM_BINS = 12;
const MAX_CELLS = { columns: 12, rows: 6 };
const MAX_DOTS = 80;

/**
 * How a widget's chart is drawn, by its subtype: the first input's value, as the kind of chart it is,
 * or the inputs it names.
 */
const DRAWERS: Record<string, (value: ValueJson, input: (name: string) => ValueJson | undefined) => Drawn | undefined> = {
  'Line Chart': (value) => lines(columnsOf(value)),
  'Fan Chart': (value) => lines(columnsOf(value)),
  'Stock Chart': (value) => candles(columnsOf(value)),
  'Bar Chart': (value) => bars(columnsOf(value)[0]?.values ?? []),
  Histogram: (value) => bars(histogram(columnsOf(value)[0]?.values ?? [])),
  'Single Histogram': (value) => bars(histogram(columnsOf(value)[0]?.values ?? [])),
  Heatmap: (value) => value.dataframe && heatmap(frameColumns(value.dataframe)),
  'Sunburst Chart': (value) => value.dataframe && rings(value.dataframe),
  'Pie Chart': (value) => value.dataframe && rings(value.dataframe),
  'Regression Chart': (_, input) => points(input('X'), input('Y')),
};

interface Drawn {
  chart: PreviewChart;
  /** The SVG's elements. */
  body: string;
}

/**
 * The dagboard's picture: the first of its charts, in the order of its tabs, its panels and their
 * layout, that `results` has values for and that can be drawn. `results` holds each widget's inputs,
 * as a compute's or a snapshot's do.
 */
export function dagboardPreview(dagboard: DagboardJson, results: DagResultsJson): Preview | undefined {
  const byId = new Map((results.results ?? []).map((node) => [node.id ?? 0, node]));
  for (const { id, subtype } of charts(dagboard)) {
    const items = byId.get(id)?.inputs?.items ?? [];
    const value = items[0]?.value;
    const drawn = value && DRAWERS[subtype]!(value, (name) => items.find((item) => item.name === name)?.value);
    if (drawn) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PREVIEW_WIDTH} ${PREVIEW_HEIGHT}" fill="none">${drawn.body}</svg>`;
      return { chart: drawn.chart, svg };
    }
  }
  return undefined;
}

/** The dagboard's widgets that are charts this draws, in the order the dagboard shows them. */
function charts(dagboard: DagboardJson): { id: number; subtype: string }[] {
  return (dagboard.tabs ?? []).flatMap((tab) => (tab.outputPanels ?? []).flatMap((panel) =>
    [...(panel.visualizationWidgets ?? [])].sort((a, b) => compare(place(a), place(b))).flatMap(({ widget }) => {
      const subtype = widget?.widgetSubtype ?? '';
      return widget?.id !== undefined && subtype in DRAWERS ? [{ id: widget.id, subtype }] : [];
    })));
}

// Where the widget is in its panel's widest layout: its row, then its column
function place({ layoutByLayoutmode = {} }: VisualizationWidgetJson): [number, number] {
  const modes = Object.keys(layoutByLayoutmode).map(Number);
  const layout = modes.length > 0 ? layoutByLayoutmode[Math.max(...modes)] : undefined;
  return [layout?.row ?? 0, layout?.column ?? 0];
}

const compare = ([rowA, columnA]: [number, number], [rowB, columnB]: [number, number]) => rowA - rowB || columnA - columnB;

// The values

interface Column {
  name: string;
  values: (number | null)[];
  /** Whether it holds floats, rather than ints. */
  floats: boolean;
}

/** An array's numbers, with null for each that's missing: masked, NaN or infinite. Undefined for an array of anything else. */
function numbers(array: ArrayJson | undefined): (number | null)[] | undefined {
  const items: (number | string)[] | undefined = array?.doubles?.items ?? array?.floats?.items ?? array?.ints?.items;
  if (items === undefined) {
    return undefined;
  }
  const masked = array!.masked ?? {};
  return items.map((item, i) => {
    const n = Number(item);
    return i in masked || !Number.isFinite(n) ? null : n;
  });
}

const sizeOf = (dimension: DimensionJson): number => {
  const values = dimension.values;
  const items: unknown[] = values?.strings?.items ?? values?.timestamps?.items ?? values?.ints?.items ?? values?.doubles?.items ?? values?.floats?.items ?? [];
  return dimension.size || items.length;
};

/** A value's columns: a series', or a dataframe's. */
function columnsOf(value: ValueJson): Column[] {
  return value.series ? seriesColumns(value.series) : value.dataframe ? frameColumns(value.dataframe) : [];
}

/**
 * A series' columns: its values, or one column for each label of its last dimension when it has
 * two or more, since the values run through the last dimension fastest. None for a sparse series.
 */
function seriesColumns(series: SeriesJson): Column[] {
  const values = numbers(series.values);
  if (values === undefined || (series.sparse ?? []).length > 0) {
    return [];
  }
  const floats = series.values?.ints === undefined;
  const dimensions = series.index?.dimensions ?? [];
  const last = dimensions.length > 1 ? dimensions[dimensions.length - 1]! : undefined;
  const width = last === undefined ? 1 : sizeOf(last);
  if (width <= 1 || values.length % width !== 0) {
    return [{ name: '', values, floats }];
  }
  const names = last?.values?.strings?.items ?? [];
  return Array.from({ length: width }, (_, j) => ({ name: names[j] ?? '', values: values.filter((_, i) => i % width === j), floats }));
}

/** A dataframe's columns of numbers, by name. None for a sparse one. */
function frameColumns(frame: DataFrameJson): Column[] {
  if ((frame.sparse ?? []).some(({ items = [] }) => items.length > 0)) {
    return [];
  }
  const names = frame.colsIndex?.dimensions?.[0]?.values?.strings?.items ?? [];
  return (frame.arrays ?? []).flatMap((array, i) => {
    const values = numbers(array);
    return values === undefined ? [] : [{ name: names[i] ?? '', values, floats: array.ints === undefined }];
  });
}

const present = (values: (number | null)[]): number[] => values.filter((value): value is number => value !== null);

const mean = (values: number[]): number | null => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length);

/** The `i`th of `count` runs of `items` that follow each other, of about the same length. */
const run = <T>(items: T[], i: number, count: number): T[] => items.slice(Math.floor((i * items.length) / count), Math.floor(((i + 1) * items.length) / count));

/** `values` in at most `max` buckets of consecutive values, each with what `reduce` makes of its numbers. */
function buckets<T>(values: T[], max: number, reduce: (bucket: T[]) => number | null): (number | null)[] {
  const count = Math.min(max, values.length);
  return Array.from({ length: count }, (_, b) => reduce(run(values, b, count)));
}

const means = (values: (number | null)[], max: number) => buckets(values, max, (bucket) => mean(present(bucket)));

/**
 * The lowest and the highest of `values`, or undefined when it has none.
 * A loop, as Math.min(...values) overflows the stack on a long series.
 */
function extent(values: (number | null)[]): [number, number] | undefined {
  let range: [number, number] | undefined;
  for (const value of present(values)) {
    if (range === undefined) {
      range = [value, value];
    } else if (value < range[0]) {
      range[0] = value;
    } else if (value > range[1]) {
      range[1] = value;
    }
  }
  return range;
}

// The drawing

const coordinate = (n: number) => String(Math.round(n * 10) / 10 || 0);

/** Where `value` is, from the bottom margin at `min` to the top one at `max`, or the middle when they're the same. */
function y(value: number, [min, max]: [number, number]): number {
  return max === min ? PREVIEW_HEIGHT / 2 : PREVIEW_HEIGHT - PAD_Y - ((value - min) / (max - min)) * (PREVIEW_HEIGHT - 2 * PAD_Y);
}

/** The middle of the `i`th of `count` equal slots across the picture. */
const slot = (i: number, count: number) => PAD_X + ((i + 0.5) * (PREVIEW_WIDTH - 2 * PAD_X)) / count;

/**
 * Up to three lines, in teal, amber and blue, each a polyline for every run without a gap. Lines of
 * like size, within ten times of each other, such as two measures of one thing, share a scale, and
 * each has its own otherwise, so that each shows its shape.
 */
function lines(columns: Column[]): Drawn | undefined {
  const drawn = columns.map(({ values }) => means(values, MAX_POINTS)).filter((points) => extent(points)).slice(0, MAX_LINES);
  if (drawn.length === 0) {
    return undefined;
  }
  const ranges = drawn.map((points) => extent(points)!);
  const all = extent(ranges.flat())!;
  const size = ([min, max]: [number, number]) => Math.max(Math.abs(min), Math.abs(max));
  const shared = ranges.every((range) => size(range) >= size(all) / 10);
  const x = (i: number, count: number) => (count === 1 ? PREVIEW_WIDTH / 2 : PAD_X + (i * (PREVIEW_WIDTH - 2 * PAD_X)) / (count - 1));
  const body = drawn.map((points, line) => {
    const range = shared ? all : ranges[line]!;
    const runs: string[][] = [[]];
    points.forEach((value, i) => {
      if (value === null) {
        runs.push([]);
      } else {
        runs[runs.length - 1]!.push(`${coordinate(x(i, points.length))},${coordinate(y(value, range))}`);
      }
    });
    return runs.filter((run) => run.length > 0).map((run) =>
      `<polyline points="${run.join(' ')}" stroke="${LINE_COLORS[line]}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  });
  // The first line on top
  return { chart: 'lines', body: body.reverse().join('') };
}

/** A price's candles, from its open, high, low and close columns, or its lines when it hasn't all four. */
function candles(columns: Column[]): Drawn | undefined {
  const field = (name: string) => columns.find((column) => new RegExp(`(^|[._ ])${name}$`, 'i').test(column.name))?.values;
  const [open, high, low, close] = ['open', 'high', 'low', 'close'].map(field);
  if (!open || !high || !low || !close) {
    return lines(columns);
  }
  const rows = Array.from({ length: close.length }, (_, i) => i);
  const count = Math.min(MAX_CANDLES, rows.length);
  const first = (values: (number | null)[]) => (bucket: number[]) => present(bucket.map((i) => values[i] ?? null))[0] ?? null;
  const last = (values: (number | null)[]) => (bucket: number[]) => present(bucket.map((i) => values[i] ?? null)).at(-1) ?? null;
  const highest = (bucket: number[]) => extent(bucket.map((i) => high[i] ?? null))?.[1] ?? null;
  const lowest = (bucket: number[]) => extent(bucket.map((i) => low[i] ?? null))?.[0] ?? null;
  const [opens, highs, lows, closes] = [first(open), highest, lowest, last(close)].map((reduce) => buckets(rows, count, reduce));
  const range = extent([...lows!, ...highs!]);
  if (range === undefined) {
    return undefined;
  }
  const width = Math.max(1, ((PREVIEW_WIDTH - 2 * PAD_X) / count) * 0.6);
  const body = opens!.map((o, b) => {
    const [h = null, l = null, c = null] = [highs![b], lows![b], closes![b]];
    if (o === null || h === null || l === null || c === null) {
      return '';
    }
    const color = c >= o ? UP : DOWN;
    const x = slot(b, count);
    const top = y(Math.max(o, c), range);
    return `<line x1="${coordinate(x)}" y1="${coordinate(y(h, range))}" x2="${coordinate(x)}" y2="${coordinate(y(l, range))}" stroke="${color}" stroke-width="1.2"/>`
      + `<rect x="${coordinate(x - width / 2)}" y="${coordinate(top)}" width="${coordinate(width)}" height="${coordinate(Math.max(1, y(Math.min(o, c), range) - top))}" fill="${color}"/>`;
  });
  return { chart: 'candles', body: body.join('') };
}

/** How many of `values` fall in each of equal bins between their lowest and highest. */
function histogram(values: (number | null)[]): number[] {
  const range = extent(values);
  if (range === undefined) {
    return [];
  }
  const [min, max] = range;
  const counts = new Array<number>(max === min ? 1 : HISTOGRAM_BINS).fill(0);
  for (const value of present(values)) {
    counts[Math.min(counts.length - 1, Math.floor(((value - min) / (max - min || 1)) * counts.length))]! += 1;
  }
  return counts;
}

/** Up to 16 bars from zero, the values' means when there are more: up in teal, and down in amber. */
function bars(values: (number | null)[]): Drawn | undefined {
  const drawn = means(values, MAX_BARS);
  const range = extent([0, ...drawn]);
  if (range === undefined || drawn.every((value) => value === null)) {
    return undefined;
  }
  const width = ((PREVIEW_WIDTH - 2 * PAD_X) / drawn.length) * 0.7;
  const zero = y(0, range);
  const body = drawn.map((value, i) => {
    if (value === null) {
      return '';
    }
    const top = Math.min(zero, y(value, range));
    return `<rect x="${coordinate(slot(i, drawn.length) - width / 2)}" y="${coordinate(top)}" width="${coordinate(width)}" height="${coordinate(Math.max(1, Math.abs(y(value, range) - zero)))}" rx="2" fill="${value < 0 ? DOWN : UP}"/>`;
  });
  return { chart: 'bars', body: body.join('') };
}

/** A heatmap's cells, its columns across and its rows down, at most 12 by 6, each the mean of what it covers, darker for more. */
function heatmap(columns: Column[]): Drawn | undefined {
  const across = Math.min(MAX_CELLS.columns, columns.length);
  const down = Math.min(MAX_CELLS.rows, Math.max(0, ...columns.map(({ values }) => values.length)));
  const grid = Array.from({ length: across }, (_, c) => Array.from({ length: down }, (_, r) =>
    mean(run(columns, c, across).flatMap(({ values }) => present(run(values, r, down))))));
  const range = extent(grid.flat());
  if (range === undefined) {
    return undefined;
  }
  const [min, max] = range;
  const gap = 3;
  const width = (PREVIEW_WIDTH - 2 * PAD_X + gap) / across - gap;
  const height = (PREVIEW_HEIGHT - 2 * PAD_Y + gap) / down - gap;
  const body = grid.flatMap((cells, c) => cells.map((value, r) => value === null
    ? ''
    : `<rect x="${coordinate(PAD_X + c * (width + gap))}" y="${coordinate(PAD_Y + r * (height + gap))}" width="${coordinate(width)}" height="${coordinate(height)}" `
      + `rx="2" fill="${CELL}" fill-opacity="${coordinate(0.15 + (max === min ? 0.5 : (value - min) / (max - min)) * 0.75)}"/>`));
  return { chart: 'heatmap', body: body.join('') };
}

/** A series' columns, each with the times of its values, which its first dimension holds. */
function timedColumns(value: ValueJson | undefined): { times: string[]; columns: Column[] } | undefined {
  const times = value?.series?.index?.dimensions?.[0]?.values?.timestamps?.items;
  return times === undefined ? undefined : { times: times.map(String), columns: seriesColumns(value!.series!) };
}

/**
 * A regression chart's points: Y against up to three of X's series, paired by their time as the
 * chart pairs them, such as a group's points each, in teal, amber and blue; at most 80, spread
 * evenly over them.
 */
function points(xs: ValueJson | undefined, ys: ValueJson | undefined): Drawn | undefined {
  const [across, up] = [timedColumns(xs), timedColumns(ys)];
  const ups = new Map(up?.columns[0]?.values.map((value, i) => [up.times[i]!, value]));
  const dots = (across?.columns ?? []).slice(0, MAX_LINES).flatMap(({ values }, color) => values.flatMap((value, i) => {
    const other = ups.get(across!.times[i]!);
    return value === null || other === undefined || other === null ? [] : [{ x: value, y: other, color }];
  }));
  if (dots.length === 0) {
    return undefined;
  }
  const step = Math.ceil(dots.length / MAX_DOTS);
  const drawn = dots.filter((_, i) => i % step === 0);
  const [xRange, yRange] = [extent(drawn.map((dot) => dot.x))!, extent(drawn.map((dot) => dot.y))!];
  const left = ([min, max]: [number, number], value: number) =>
    max === min ? PREVIEW_WIDTH / 2 : PAD_X + ((value - min) / (max - min)) * (PREVIEW_WIDTH - 2 * PAD_X);
  const body = drawn.map((dot) =>
    `<circle cx="${coordinate(left(xRange, dot.x))}" cy="${coordinate(y(dot.y, yRange))}" r="2.6" fill="${LINE_COLORS[dot.color]}"/>`);
  return { chart: 'points', body: body.join('') };
}

/**
 * A sunburst's or a pie's rings: the first float column's size, by the rows' first label, and around
 * it by their second, each in its parent's colour.
 */
function rings(frame: DataFrameJson): Drawn | undefined {
  const columns = frameColumns(frame);
  const values = (columns.find(({ floats }) => floats) ?? columns[0])?.values;
  const dimensions = frame.rowsIndex?.dimensions ?? [];
  if (values === undefined || dimensions.length === 0) {
    return undefined;
  }
  const sizes = dimensions.map(sizeOf);
  // Each row's place in the first two labels, which run slowest first
  const stride = (level: number) => sizes.slice(level + 1).reduce((product, size) => product * size, 1);
  const [inner, outer] = [0, 1].map((level) => level < sizes.length
    ? Array.from({ length: sizes.slice(0, level + 1).reduce((product, size) => product * size, 1) }, (_, group) =>
      present(values.filter((_, row) => Math.floor(row / stride(level)) === group)).reduce((sum, value) => sum + Math.abs(value), 0))
    : undefined);
  const total = inner!.reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    return undefined;
  }
  const [cx, cy] = [PREVIEW_WIDTH / 2, PREVIEW_HEIGHT / 2];
  const color = (group: number) => RING_COLORS[group % RING_COLORS.length]!;
  // Each size an arc of the circle, clockwise from the top
  const ring = (sizes: number[], radius: number, strokeWidth: number, stroke: (i: number) => string) => {
    const circumference = 2 * Math.PI * radius;
    let start = 0;
    return sizes.map((size, i) => {
      const length = (size / total) * circumference;
      const arc = `<circle cx="${cx}" cy="${cy}" r="${radius}" ${stroke(i)} stroke-width="${strokeWidth}" `
        + `stroke-dasharray="${coordinate(length)} ${coordinate(circumference - length)}" stroke-dashoffset="${coordinate(circumference / 4 - start)}"/>`;
      start += length;
      return size === 0 ? '' : arc;
    }).join('');
  };
  if (outer === undefined) {
    return { chart: 'rings', body: ring(inner!, 30, 18, (i) => `stroke="${color(i)}"`) };
  }
  const children = outer.length / inner!.length;
  const body = ring(inner!, 21, 14, (i) => `stroke="${color(i)}"`)
    + ring(outer, 37, 12, (i) => `stroke="${color(Math.floor(i / children))}" stroke-opacity="${i % 2 === 0 ? '0.8' : '0.5'}"`);
  return { chart: 'rings', body };
}
