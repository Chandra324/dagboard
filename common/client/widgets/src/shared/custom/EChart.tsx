import { t } from '@microquant/model/core/i18n/locale';
import {
  fromZoneTime,
  zoneTime,
} from '@microquant/model/core/utils/date-utils';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  init,
  type ECElementEvent,
  type ECharts,
  type EChartsCoreOption,
} from 'echarts/core';

import { echartsTheme, type ChartLook } from '../chart-theme.ts';
import { fitWithCharts } from '../report-layout.ts';
import { echartsLocale } from '../utils/echarts-locale.ts';
import { hasTimeAxis, inTimeZone, movesTimes } from '../utils/echarts-option.ts';
import { useSelectionReset } from '../view-state.ts';
import ChartLegend, {
  type LegendItem,
  type LegendMarker,
} from './ChartLegend.tsx';

/**
 * An ECharts chart that fills its container, in the look's theme and renderer: SVG in a report and
 * while a dagboard prints, so that it prints as vectors. It can show its legend in HTML below it
 * (ChartLegend.tsx), and marks where its plot is with `data-chart-plot`, as the app's browser tests
 * find it. It draws its times in the chosen time zone (inTimeZone), and a chart of days in UTC, and
 * gives the times of a drag and a click as the instants they are.
 */
export interface EChartProps {
  /** The chart's option, which replaces the one before in place: only the first animates. */
  option: EChartsCoreOption;
  look: ChartLook;
  /**
   * Shows the series' legend below the chart, as buttons that show and hide them, in place of
   * ECharts' own, which the option hides then.
   */
  legend?: boolean;
  /**
   * Called with the range of the x axis that a drag across the plot picks, which the chart zooms
   * to, as Highcharts' `zoomType: 'x'` does, and with none when the zoom goes back to the whole
   * range, as its Reset zoom button, which shows while zoomed, does. The option needs the toolbox's
   * dataZoom feature. On a time axis, its times are the instants, in whatever time zone the chart
   * shows them. Each new option while zoomed calls it again with the range it keeps, so that the
   * widget can send the range's rows of the new data where they changed (`sameValues`).
   */
  onRange?: (range: [number, number] | undefined, chart: ECharts) => void;
  /** The output the widget sends its range as, which the dagboard's Reset zoom clears. */
  rangeOutput?: string;
  /**
   * The range the widget's output holds, as instants, which the chart starts zoomed to when it's
   * drawn anew, such as after a reload or in the report, so that it shows the range its linked
   * bricks read, with its Reset zoom.
   */
  range?: [number, number];
  /**
   * Called with a click on the plot: its value on the x axis, the instant on a time axis, and its
   * pixel.
   */
  onPlotClick?: (chart: ECharts, x: number, pixel: [number, number]) => void;
  /** Called with a click on a series' point, bar or slice, as Highcharts' `point.events.click`. */
  onPointClick?: (point: ECElementEvent, chart: ECharts) => void;
  /** Called with a click on none of the chart's elements, such as the space around a pie. */
  onBlankClick?: (chart: ECharts, pixel: [number, number]) => void;
}

export default function EChart({
  option,
  look,
  legend = false,
  onRange,
  range,
  rangeOutput = 'Selected Range',
  onPlotClick,
  onPointClick,
  onBlankClick,
}: EChartProps) {
  const { renderer } = look;
  const theme = useMemo(() => echartsTheme(look), [look]);
  // The option in the chosen time zone, drawn again when it changes, and ECharts' locale for the
  // chosen language, which names the months on its time axes
  const { timeZone, language } = useLocaleChoice();
  const locale = echartsLocale(language);
  const drawnOption = useMemo(
    () => inTimeZone(option as Record<string, unknown>),
    // inTimeZone reads the time zone itself
    [option, timeZone]
  );
  // Which of the option's first x and y axes are time axes, and whether the chart draws their times
  // moved into the chosen time zone, which it gives back, from a drag along them or a click, as
  // instants. A chart of days draws them as they are.
  const timeAxis = useRef({ x: false, y: false, moved: false });
  timeAxis.current = {
    ...hasTimeAxis(option as Record<string, unknown>),
    moved: movesTimes(option as Record<string, unknown>),
  };
  const element = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts>(undefined);
  // The handlers as the last render gave them, which the chart's events call
  const handlers = useRef({ onRange, onPlotClick, onPointClick, onBlankClick });
  handlers.current = { onRange, onPlotClick, onPointClick, onBlankClick };
  const [items, setItems] = useState<LegendItem[]>([]);
  const [plot, setPlot] = useState<Rect>();
  // The range a drag zoomed to, which the chart keeps over a new option, as Highcharts keeps its
  // zoom over new data: a selection's linked bricks compute again while the chart shows it. Its
  // times are instants, which the chart's axis shows moved into the chosen time zone. A chart
  // drawn anew starts at the range its output holds.
  const zoom = useRef<[number, number] | undefined>(onRange ? range : undefined);
  const [zoomed, setZoomed] = useState(zoom.current !== undefined);
  // Whether the chart has drawn an option, which only the first draws with its animation
  const drawn = useRef(false);
  // Whether the last press on the chart was a finger's, which scrolls the page rather than
  // selecting, as a one-finger drag does in Highcharts: a mouse or a pen still selects
  const touched = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const instance = init(element.current!, theme, { renderer, locale });
    chart.current = instance;
    instance.on('datazoom', (event) => {
      // The toolbox's zoom gives a batch: values for a range, and percentages to go back to the
      // whole range. A zoom that a widget sets itself gives none.
      const { batch } = event as {
        batch?: { startValue?: unknown; endValue?: unknown }[];
      };
      const range = batch?.[0];
      if (range === undefined) return;
      const instant = (value: number) =>
        timeAxis.current.moved ? fromZoneTime(value) : value;
      const values: [number, number] | undefined =
        typeof range.startValue == 'number' && typeof range.endValue == 'number'
          ? [instant(range.startValue), instant(range.endValue)]
          : undefined;
      zoom.current = values;
      setZoomed(values !== undefined);
      handlers.current.onRange?.(values, instance);
    });
    instance.on('click', (event) =>
      handlers.current.onPointClick?.(event, instance)
    );
    instance.on('legendselectchanged', (event) => {
      const { selected } = event as { selected: Record<string, boolean> };
      setItems((items) =>
        items.map((item) => ({ ...item, shown: selected[item.name] ?? true }))
      );
    });
    instance.on('finished', () =>
      setPlot((plot) => {
        const rect = plotOf(instance);
        return JSON.stringify(rect) == JSON.stringify(plot) ? plot : rect;
      })
    );
    instance.getZr().on('click', (event) => {
      const pixel: [number, number] = [event.offsetX, event.offsetY];
      if (event.target === undefined)
        handlers.current.onBlankClick?.(instance, pixel);
      if (instance.containPixel({ gridIndex: 'all' }, pixel)) {
        const x = instance.convertFromPixel({ xAxisIndex: 0 }, pixel[0]);
        if (typeof x == 'number')
          handlers.current.onPlotClick?.(
            instance,
            timeAxis.current.x && timeAxis.current.moved
              ? fromZoneTime(x)
              : x,
            pixel
          );
      }
    });
    const resize = () => instance.resize();
    const observer =
      typeof ResizeObserver == 'undefined'
        ? undefined
        : new ResizeObserver(resize);
    observer?.observe(element.current!);
    const stopFitting = fitWithCharts(resize);
    return () => {
      stopFitting();
      observer?.disconnect();
      instance.dispose();
      chart.current = undefined;
    };
  }, [theme, renderer, locale]);

  useEffect(() => {
    const instance = chart.current!;
    // The drag's select goes off first: a new option makes ECharts' toolbox anew without taking
    // the old one's drag off the chart, so a drag would select once more for each option before
    // it, each time within the range the one before zoomed to
    if (handlers.current.onRange) {
      selectByDrag(instance, false);
    }
    const shown = legend
      ? { ...drawnOption, legend: { show: false } }
      : drawnOption;
    // An option after the first, such as new data while bricks compute again, draws in place:
    // its series would grow in again, and the zoom kept over it would move in from the whole range
    instance.setOption(drawn.current ? { ...shown, animation: false } : shown, {
      notMerge: true,
    });
    setItems(legend ? legendOf(instance, option, look) : []);
    if (zoom.current) {
      const [startValue, endValue] = zoom.current.map((value) =>
        timeAxis.current.moved ? zoneTime(value) : value
      );
      instance.dispatchAction({ type: 'dataZoom', startValue, endValue });
      // New data under the zoom: the bricks that read the range compute from what the chart shows
      handlers.current.onRange?.(zoom.current, instance);
    }
    setZoomed(zoom.current !== undefined);
    if (drawn.current && look.animation) {
      instance.setOption({ animation: true });
    }
    drawn.current = true;
    if (handlers.current.onRange && !touched.current) {
      // A drag across the plot selects, as it does in Highcharts, without the toolbox's button
      selectByDrag(instance, true);
    }
  }, [option, drawnOption, theme, renderer, locale, legend, look]);

  // ECharts' select takes the drag's touch events, and so the page's scroll, from the moment a
  // finger touches the plot: it goes off before ECharts hears a touch, and on again before it hears
  // a mouse or a pen
  useEffect(() => {
    const target = box.current!;
    const pressed = (byTouch: boolean) => {
      const instance = chart.current;
      if (touched.current === byTouch) return;
      touched.current = byTouch;
      if (instance && handlers.current.onRange) selectByDrag(instance, !byTouch);
    };
    const onPointerDown = (event: PointerEvent) =>
      pressed(event.pointerType === 'touch');
    const onTouchStart = () => pressed(true);
    target.addEventListener('pointerdown', onPointerDown, { capture: true });
    target.addEventListener('touchstart', onTouchStart, {
      capture: true,
      passive: true,
    });
    return () => {
      target.removeEventListener('pointerdown', onPointerDown, {
        capture: true,
      });
      target.removeEventListener('touchstart', onTouchStart, { capture: true });
    };
  }, []);

  const toggle = (name: string) =>
    chart.current?.dispatchAction({ type: 'legendToggleSelect', name });
  // As Highcharts' button does, back to the whole range, which a widget hears as no range
  const resetZoom = () => {
    const instance = chart.current;
    if (!instance) return;
    instance.dispatchAction({ type: 'dataZoom', start: 0, end: 100 });
    zoom.current = undefined;
    setZoomed(false);
    handlers.current.onRange?.(undefined, instance);
  };
  // The dagboard can reset it too, as a brick that can't use the range offers
  useSelectionReset(onRange ? resetZoom : undefined, [rangeOutput]);
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
      }}
    >
      <div ref={box} style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <div
          ref={element}
          role="img"
          style={{ height: '100%', width: '100%' }}
        />
        {plot && (
          <div
            data-chart-plot=""
            aria-hidden="true"
            style={{ position: 'absolute', pointerEvents: 'none', ...plot }}
          />
        )}
        {zoomed && (
          <button
            type="button"
            className="report-screen-only"
            onClick={resetZoom}
            style={{
              position: 'absolute',
              top: 4,
              right: 8,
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
      {legend && <ChartLegend items={items} look={look} onToggle={toggle} />}
    </div>
  );
}

/** Turns on or off the toolbox's zoom select, with which a drag across the plot selects a range. */
function selectByDrag(chart: ECharts, active: boolean) {
  chart.dispatchAction({
    type: 'takeGlobalCursor',
    key: 'dataZoomSelect',
    dataZoomSelectActive: active,
  });
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// Where the chart's first grid draws its plot, which ECharts' API doesn't give but its model keeps
function plotOf(chart: ECharts): Rect | undefined {
  type Grid = {
    coordinateSystem?: { getRect(): Rect & { x: number; y: number } };
  };
  const model = (
    chart as unknown as {
      getModel?: () => {
        getComponent(type: string, index: number): Grid | undefined;
      };
    }
  ).getModel?.();
  const rect = model?.getComponent('grid', 0)?.coordinateSystem?.getRect();
  return (
    rect && {
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
    }
  );
}

/**
 * The series in a chart's legend, as ECharts' own legend lists them: each series by its name, or
 * each of a pie's slices, in the colors the chart gives them.
 */
function legendOf(
  chart: ECharts,
  option: EChartsCoreOption,
  look: ChartLook
): LegendItem[] {
  const colorOf = (finder: Record<string, number>) => {
    const color = chart.getVisual(finder, 'color');
    return typeof color == 'string' ? color : look.text;
  };
  const series = [option.series ?? []].flat() as {
    type?: string;
    name?: string;
    data?: unknown[];
    symbol?: string;
    symbolRotate?: number;
  }[];
  const items = series.flatMap((entry, seriesIndex): LegendItem[] => {
    if (entry.type == 'pie')
      return (entry.data ?? []).flatMap((slice, dataIndex) => {
        const { name } = (slice ?? {}) as { name?: unknown };
        return typeof name == 'string'
          ? [
              {
                name,
                color: colorOf({ seriesIndex, dataIndex }),
                symbol: 'rect',
                shown: true,
              },
            ]
          : [];
      });
    if (typeof entry.name != 'string') return [];
    return [
      {
        name: entry.name,
        color: colorOf({ seriesIndex }),
        symbol:
          entry.type == 'line'
            ? 'line'
            : entry.type == 'scatter'
              ? 'circle'
              : 'rect',
        marker: markerOf(entry.symbol, entry.symbolRotate),
        shown: true,
      },
    ];
  });
  // ECharts' legend lists a name once, with the first marker its series set, such as a scatter's
  // points under its trend line
  const marked = (name: string) =>
    items.find((item) => item.name == name && item.marker)?.marker;
  return items
    .filter(
      (item, index) =>
        items.findIndex((other) => other.name == item.name) == index
    )
    .map((item) => ({ ...item, marker: marked(item.name) }));
}

// The Highcharts marker an ECharts symbol draws, as the widgets map them
function markerOf(
  symbol: string | undefined,
  rotate: number | undefined
): LegendMarker | undefined {
  if (symbol == 'rect') return 'square';
  if (symbol == 'triangle') return rotate == 180 ? 'triangle-down' : 'triangle';
  return symbol == 'circle' || symbol == 'diamond' ? symbol : undefined;
}
