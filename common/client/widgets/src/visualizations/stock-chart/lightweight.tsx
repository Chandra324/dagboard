// The Stock Chart on TradingView Lightweight Charts, its default drawing, in the colors and
// fonts of the ECharts widgets' theme. It takes the same slots and settings as the
// Highcharts widget (in @microquant/widgets-highcharts), and sends the same outputs: a click sends
// its time, and a drag across the plot selects a range, which the chart zooms to, until its Reset
// zoom button goes back to the whole range and sends an empty one, as Highcharts' `zoomType: 'x'`
// does. Lightweight Charts' own scrolling and scaling are off, as Highcharts' chart had neither,
// and its plot is marked with `data-chart-plot`, as EChart's is. Its legend is the ECharts widgets'
// (ChartLegend.tsx), whose buttons show and hide each series, as Highcharts' legend does.
// Lightweight Charts draws only on a canvas, which would print as a picture, so in a report and
// while a dagboard prints the chart draws with ECharts' candlestick as SVG (echarts.tsx), which
// prints as vectors. Its licence asks for TradingView's notice and a link on a page users
// reach: where the edition's Licences page shows them, as the app's does, the chart's own
// attribution logo is off, and elsewhere, as in studio, the chart shows the logo, which links to
// TradingView (chart-credits.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatLocale,
  numberFormat,
  t,
} from '@microquant/model/core/i18n/locale';
import {
  fromZoneTime,
  zoneTime,
} from '@microquant/model/core/utils/date-utils';
import { filterTimeseries } from '@microquant/model/dashboards/utils/timeseries-util';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  LineSeries,
  type CandlestickData,
  type ChartOptions,
  type DeepPartial,
  type ISeriesApi,
  type LineData,
  type PriceFormatCustom,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';

import { useChartLogoShown } from '../../shared/chart-credits.ts';
import { useChartLook, type ChartLook } from '../../shared/chart-theme.ts';
import { describeTimeSeries } from '../../shared/utils/chart-description.ts';
import ChartLegend from '../../shared/custom/ChartLegend.tsx';
import { fitWithCharts, useInReport } from '../../shared/report-layout.ts';
import {
  rangeOfSelection,
  sameValues,
} from '../../shared/utils/chart-utils.ts';
import { useSelectionReset } from '../../shared/view-state.ts';
import type { StockChartVizWidgetProps } from './config.ts';
import PrintedStockChart from './echarts.tsx';
import { useStockData } from './stock-data.ts';

// How far a drag goes, in pixels, before it selects a range rather than clicks
const DRAG_PX = 4;

/** Where the chart draws its first pane's plot, in its container, and the space on its right. */
interface Plot {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
}

/** A timestamp in milliseconds as Lightweight Charts' time, in seconds. */
const secondsOf = (ms: number) => Math.round(ms / 1000) as UTCTimestamp;

const asIs = (ms: number) => ms;

/**
 * How the chart moves its times, which Lightweight Charts shows in UTC, to show them in the chosen
 * time zone, and back: by its offset there (zoneTime), for data within a day. Days, at
 * midnight UTC, stay the days they are, as a table's dates do, and so does every time where the
 * time zone is "Automatic", as the chart showed them before there was a choice.
 */
export function timeShift(withTimes: boolean): {
  to: (ms: number) => number;
  from: (ms: number) => number;
} {
  return withTimes
    ? { to: zoneTime, from: fromZoneTime }
    : { to: asIs, from: asIs };
}

/** Points for Lightweight Charts, which takes them once a time and in order. */
export function inOrder<T extends { time: UTCTimestamp }>(points: T[]): T[] {
  const sorted = [...points].sort((a, b) => a.time - b.time);
  return sorted.filter(
    (point, i) => i == 0 || point.time != sorted[i - 1]!.time
  );
}

/**
 * Candles of timestamp, open, high, low and close, as Lightweight Charts' candlestick data, at
 * their times moved by `shift`.
 */
export function candlesOf(
  data: readonly (readonly number[])[],
  shift: (ms: number) => number = asIs
): CandlestickData<UTCTimestamp>[] {
  return inOrder(
    data.map(([timestamp, open, high, low, close]) => ({
      time: secondsOf(shift(timestamp!)),
      open: open!,
      high: high!,
      low: low!,
      close: close!,
    }))
  );
}

/**
 * Points of timestamp and value, as Lightweight Charts' line data, at their times moved by
 * `shift`.
 */
export function pointsOf(
  data: readonly (readonly number[])[],
  shift: (ms: number) => number = asIs
): LineData<UTCTimestamp>[] {
  return inOrder(
    data.map(([timestamp, value]) => ({
      time: secondsOf(shift(timestamp!)),
      value: value!,
    }))
  );
}

/**
 * What a screen reader says of the chart, as of the ECharts time charts: its series, the time
 * they cover, and each one's values, a candle's by its close.
 */
export function describeStock(
  candles: readonly { name: string; data: readonly (readonly number[])[] }[],
  lines: readonly { name: string; data: readonly (readonly number[])[] }[]
): string {
  return describeTimeSeries('stock', [
    ...candles.map(({ name, data }) => ({
      name,
      data: data.map(([timestamp, , , , close]) => [timestamp!, close!]),
    })),
    ...lines,
  ]);
}

// Past this many decimals, a price is too small to tell apart from the next on the scale
const MOST_PRICE_DECIMALS = 10;

/**
 * How many decimals a series' prices show: two, as for most currencies' prices, or more for small
 * ones, so that its greatest price has five significant digits, such as 1.0877 for a rate of
 * exchange or 0.000012340 for a coin worth a fraction of a cent.
 */
export function priceDecimals(prices: Iterable<number>): number {
  let greatest = 0;
  for (const price of prices) {
    if (Number.isFinite(price)) greatest = Math.max(greatest, Math.abs(price));
  }
  if (greatest == 0) return 2;
  return Math.min(
    MOST_PRICE_DECIMALS,
    Math.max(2, 4 - Math.floor(Math.log10(greatest)))
  );
}

/**
 * A series' price format, for its scale, its last value and the crosshair's label: its prices
 * at `priceDecimals`, in the chosen formats, with a step on the scale to match. Lightweight
 * Charts' own shows two decimals and a point, so a coin at 0.0000123 would read 0.00 on a scale
 * with no steps.
 */
export function priceFormatOf(prices: Iterable<number>): PriceFormatCustom {
  const decimals = priceDecimals(prices);
  const format = numberFormat({
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return {
    type: 'custom',
    minMove: 10 ** -decimals,
    // A price that rounds to zero is 0, not -0
    formatter: (price: number) =>
      format.format(Number(price.toFixed(decimals)) || 0),
  };
}

/**
 * The browser's language, in which Lightweight Charts formats dates, or English where Intl refuses
 * its tag, as it does a headless browser's `en-US@posix`, which would stop the chart drawing.
 */
export function chartLocale(language: string): string {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(language)[0] ?? 'en-US';
  } catch {
    return 'en-US';
  }
}

/**
 * The chart's options from the look, in the ECharts widgets' colors and fonts (chart-theme.ts):
 * times as well as dates for data within a day, and TradingView's logo where `logo`.
 */
export function chartOptions(
  look: ChartLook,
  withTimes: boolean,
  logo: boolean
): DeepPartial<ChartOptions> {
  return {
    layout: {
      background: { type: ColorType.Solid, color: look.background },
      textColor: look.text,
      fontFamily: look.fontFamily,
      fontSize: look.fontSize,
      attributionLogo: logo,
      panes: { separatorColor: look.lines },
    },
    grid: {
      vertLines: { visible: false },
      horzLines: { color: look.lines },
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      // Its labels on the scales in the text's color, which follows the color scheme
      vertLine: { labelBackgroundColor: look.text },
      horzLine: { labelBackgroundColor: look.text },
    },
    // A drag selects a range rather than scrolls, and the wheel doesn't zoom, as in Highcharts
    handleScroll: false,
    handleScale: false,
    rightPriceScale: { borderVisible: false },
    leftPriceScale: { borderVisible: false },
    timeScale: { borderVisible: false, timeVisible: withTimes },
    localization: {
      locale: chartLocale(formatLocale()),
    },
  };
}

/** The Stock Chart: on Lightweight Charts on screen, and on ECharts' candlestick for print. */
export default function StockChartWidget(props: StockChartVizWidgetProps) {
  return useInReport() ? (
    <PrintedStockChart {...props} />
  ) : (
    <LightweightStockChart {...props} />
  );
}

function LightweightStockChart(props: StockChartVizWidgetProps) {
  const { inputs, outputs, onWidgetUpdate } = props;
  const series = inputs[''];
  const look = useChartLook();
  const logo = useChartLogoShown();
  const { candles, lines, axes, linesOn } = useStockData(props);
  const element = useRef<HTMLDivElement>(null);
  // The series as the chart draws them, by their names, and the names of those the legend hides,
  // which a new drawing of the chart keeps
  const drawn = useRef(new Map<string, ISeriesApi<SeriesType>>());
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const hiddenNow = useRef(hidden);
  hiddenNow.current = hidden;
  // The outputs as the last render gave them, which the chart's events send
  const latest = useRef({ series, outputs, onWidgetUpdate });
  latest.current = { series, outputs, onWidgetUpdate };
  // The range a drag selected, as instants in milliseconds, which a new drawing of the chart keeps.
  // A chart drawn anew, such as after a reload or in the report, starts at the range its output
  // holds, which its linked bricks read
  const zoom = useRef<[number, number] | undefined>(
    rangeOfSelection(outputs?.['Selected Range'])
  );
  const [zoomed, setZoomed] = useState(zoom.current !== undefined);
  const [plot, setPlot] = useState<Plot>();
  // The pixels a drag spans so far, in the container
  const [brush, setBrush] = useState<[number, number]>();
  const resetZoom = useRef(() => {});
  // The dagboard can reset it too, as a brick that can't use the range offers
  useSelectionReset(() => resetZoom.current(), ['Selected Range']);

  const withTimes = useMemo(
    () =>
      candles.some(({ data }) =>
        data.some(([timestamp]) => timestamp! % 86_400_000 != 0)
      ),
    [candles]
  );

  // Its times are in the chosen time zone, and its prices in the chosen formats
  const { timeZone, formats, language } = useLocaleChoice();

  useEffect(() => {
    const shift = timeShift(withTimes);
    // A time on the chart's time scale, from an instant, and back
    const secondOf = (ms: number) => secondsOf(shift.to(ms));
    const instantOf = (second: UTCTimestamp) => shift.from(second * 1000);
    const container = element.current!;
    const chart = createChart(container, {
      ...chartOptions(look, withTimes, logo),
      width: container.clientWidth,
      height: container.clientHeight,
    });
    const shown = (name: string) => !hiddenNow.current.has(name);
    candles.forEach(({ name, data }) => {
      const drawing = chart.addSeries(CandlestickSeries, {
        title: candles.length > 1 ? name : '',
        priceFormat: priceFormatOf(data.flatMap((candle) => candle.slice(1))),
        visible: shown(name),
        upColor: look.candles.up,
        borderUpColor: look.candles.upLine,
        wickUpColor: look.candles.upLine,
        downColor: look.candles.down,
        borderDownColor: look.candles.downLine,
        wickDownColor: look.candles.downLine,
      });
      drawing.setData(candlesOf(data, shift.to));
      drawn.current.set(name, drawing);
    });
    lines.forEach(({ name, data }, i) => {
      const drawing = chart.addSeries(
        LineSeries,
        {
          title: name,
          visible: shown(name),
          color: look.colors[(candles.length + i) % look.colors.length],
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          priceFormat: priceFormatOf(data.map((point) => point[1]!)),
          priceScaleId: linesOn == 'scale' ? 'left' : 'right',
        },
        linesOn == 'pane' ? 1 : 0
      );
      drawing.setData(pointsOf(data, shift.to));
      drawn.current.set(name, drawing);
    });
    if (linesOn == 'scale')
      chart.applyOptions({ leftPriceScale: { visible: true } });
    if (linesOn == 'pane') {
      chart
        .panes()
        .forEach((pane, i) => pane.setStretchFactor(axes[i]?.height ?? 50));
    }
    const showZoom = () => {
      if (zoom.current) {
        const [from, to] = zoom.current;
        chart
          .timeScale()
          .setVisibleRange({ from: secondOf(from), to: secondOf(to) });
      } else chart.timeScale().fitContent();
    };
    showZoom();
    // The time of each of the time scale's points: every series' times, in order, once each
    const times = [
      ...new Set(
        [
          ...candles.map(({ data }) => candlesOf(data, shift.to)),
          ...lines.map(({ data }) => pointsOf(data, shift.to)),
        ]
          .flat()
          .map(({ time }) => time)
      ),
    ].sort((a, b) => a - b);

    // A drag that selected a range isn't a click too
    let dragged = false;
    chart.subscribeClick(({ time }) => {
      if (time === undefined || dragged) return;
      const { series, outputs, onWidgetUpdate } = latest.current;
      const second = time as UTCTimestamp;
      onWidgetUpdate?.({
        ...outputs,
        'Selected Timestamp': new Date(instantOf(second)),
        'Selection at Timestamp': filterTimeseries(
          series!,
          (timestamp) => secondOf(timestamp) == second
        )!,
      });
    });

    // The range's rows, sent only where they changed, so that drawing the same data starts no run
    const sendRange = (range: [UTCTimestamp, UTCTimestamp] | undefined) => {
      const { series, outputs, onWidgetUpdate } = latest.current;
      const selected = filterTimeseries(
        series!,
        range
          ? (timestamp) => {
              const second = secondOf(timestamp);
              return second >= range[0] && second <= range[1];
            }
          : () => false
      )!;
      if (sameValues(selected, outputs?.['Selected Range'])) return;
      onWidgetUpdate?.({ ...outputs, 'Selected Range': selected });
    };
    resetZoom.current = () => {
      zoom.current = undefined;
      setZoomed(false);
      chart.timeScale().fitContent();
      sendRange(undefined);
    };
    // New data under the zoom: the bricks that read the range compute from what the chart shows
    if (zoom.current) {
      const [from, to] = zoom.current;
      sendRange([secondOf(from), secondOf(to)]);
    }

    // Where the plot is, once the chart has laid out its scales, and again as they change
    let box: Plot | undefined;
    const measure = () => {
      const left = chart.priceScale('left').width();
      const width = chart.timeScale().width();
      const { height } = chart.paneSize(0);
      box =
        width > 0 && height > 0
          ? {
              left,
              top: 0,
              width,
              height,
              right: container.clientWidth - left - width,
            }
          : undefined;
      setPlot(box);
    };
    chart.timeScale().subscribeSizeChange(measure);
    const measuring = requestAnimationFrame(measure);

    // A drag across the plot selects the range of time it spans, as Highcharts' `zoomType: 'x'`
    const xOf = (event: PointerEvent) =>
      event.clientX - container.getBoundingClientRect().left;
    const inPlot = (x: number) =>
      box ? Math.min(Math.max(x, box.left), box.left + box.width) : x;
    // The time at a pixel in the container: its nearest point's on the time scale
    const timeAt = (x: number) => {
      const logical = chart.timeScale().coordinateToLogical(x - box!.left);
      if (logical === null || !times.length) return undefined;
      return times[
        Math.min(Math.max(Math.round(logical), 0), times.length - 1)
      ];
    };
    // Where the drag started, and the pointer that drags: a finger's other touches, or the mouse
    // of a laptop with a touch screen, don't move or end it
    let start: number | undefined;
    let dragger: number | undefined;
    const dragging = (event: PointerEvent) =>
      start !== undefined && event.pointerId === dragger;
    const down = (event: PointerEvent) => {
      const x = xOf(event);
      start = undefined;
      if (event.button != 0 || !box || x < box.left || x > box.left + box.width)
        return;
      start = x;
      dragger = event.pointerId;
    };
    const move = (event: PointerEvent) => {
      if (!dragging(event)) return;
      const x = inPlot(xOf(event));
      setBrush(Math.abs(x - start!) < DRAG_PX ? undefined : [start!, x]);
    };
    // The browser takes a finger's drag as a scroll, and cancels its pointer: the drag ends with
    // no range, where the next press anywhere would otherwise end it
    const cancel = (event: PointerEvent) => {
      if (!dragging(event)) return;
      start = undefined;
      setBrush(undefined);
    };
    const up = (event: PointerEvent) => {
      if (!dragging(event)) return;
      const [x1, x2] = [start!, inPlot(xOf(event))].sort((a, b) => a - b);
      start = undefined;
      setBrush(undefined);
      if (x2! - x1! < DRAG_PX) return;
      dragged = true;
      setTimeout(() => (dragged = false));
      const from = timeAt(x1!);
      const to = timeAt(x2!);
      if (from === undefined || to === undefined || from >= to) return;
      zoom.current = [instantOf(from), instantOf(to)];
      setZoomed(true);
      chart.timeScale().setVisibleRange({ from, to });
      sendRange([from, to]);
    };
    container.addEventListener('pointerdown', down, { capture: true });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);

    const fit = () => {
      chart.resize(container.clientWidth, container.clientHeight, true);
      showZoom();
    };
    const observer =
      typeof ResizeObserver == 'undefined'
        ? undefined
        : new ResizeObserver(fit);
    observer?.observe(container);
    const stopFitting = fitWithCharts(fit);
    return () => {
      cancelAnimationFrame(measuring);
      container.removeEventListener('pointerdown', down, { capture: true });
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      stopFitting();
      observer?.disconnect();
      drawn.current.clear();
      chart.remove();
    };
  }, [
    candles,
    lines,
    axes,
    linesOn,
    look,
    withTimes,
    logo,
    timeZone,
    formats,
    language,
  ]);

  useEffect(() => {
    drawn.current.forEach((drawing, name) =>
      drawing.applyOptions({ visible: !hidden.has(name) })
    );
  }, [hidden]);
  const toggle = (name: string) =>
    setHidden((before) => {
      const after = new Set(before);
      if (!after.delete(name)) after.add(name);
      return after;
    });

  // What a screen reader says of the chart, in the chosen language, formats and time zone
  const description = useMemo(
    () => describeStock(candles, lines),
    [candles, lines, timeZone, formats, language]
  );

  const legend = [
    ...candles.map(({ name }) => ({
      name,
      color: look.candles.up,
      symbol: 'rect' as const,
      shown: !hidden.has(name),
    })),
    ...lines.map(({ name }, i) => ({
      name,
      color: look.colors[(candles.length + i) % look.colors.length]!,
      symbol: 'line' as const,
      shown: !hidden.has(name),
    })),
  ];
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
      }}
    >
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {/* One image to a screen reader, named by its description: Lightweight Charts lays its
            canvases out in a table, which would read as an empty one */}
        <div role="img" aria-label={description} style={{ height: '100%', width: '100%' }}>
          <div ref={element} aria-hidden="true" style={{ height: '100%', width: '100%' }} />
        </div>
        {plot && (
          <div
            data-chart-plot=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              pointerEvents: 'none',
              left: plot.left,
              top: plot.top,
              width: plot.width,
              height: plot.height,
            }}
          />
        )}
        {brush && plot && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              pointerEvents: 'none',
              left: Math.min(...brush),
              width: Math.abs(brush[1] - brush[0]),
              top: plot.top,
              height: plot.height,
              background: look.lines,
              opacity: 0.5,
            }}
          />
        )}
        {zoomed && (
          <button
            type="button"
            className="report-screen-only"
            onClick={() => resetZoom.current()}
            style={{
              position: 'absolute',
              top: 4,
              right: (plot?.right ?? 0) + 8,
              zIndex: 3,
              padding: '2px 8px',
              border: `1px solid ${look.lines}`,
              borderRadius: 4,
              background: look.background,
              color: look.text,
              cursor: 'pointer',
              fontFamily: look.fontFamily,
              fontSize: look.fontSize * 0.75,
            }}
          >
            {t('Reset zoom')}
          </button>
        )}
      </div>
      <ChartLegend items={legend} look={look} onToggle={toggle} />
    </div>
  );
}
