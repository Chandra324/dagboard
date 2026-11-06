// The Graph Heatmap Colors as the Heatmap chart and the tables' heatmap columns read them, drawn
// without a page: the chart as SVG, and the table as a report prints it.
import createCache from '@emotion/cache';
import { DEFAULT_THEME, MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { HeatmapChart } from 'echarts/charts';
import { VisualMapComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import {
  chartLookOf,
  ChartThemeProvider,
  echartsTheme,
} from '../../shared/chart-theme.ts';
import Table from '../../shared/custom/CustomTableWidget.tsx';
import { ReportLayoutProvider } from '../../shared/report-layout.ts';
import { heatmapOption } from './echarts.tsx';

use([HeatmapChart, VisualMapComponent, SVGRenderer]);

// The app's default Graph Heatmap Colors, which the chart theme holds as its color axis' stops
const COLOR_AXIS = {
  stops: [
    [0, '#228BE6'],
    [0.5, '#FFFFFF'],
    [1, '#8B0000'],
  ],
};
const LOW = '#228be6';
const HIGH = '#8b0000';

// A value column of a low, a middle and a high value
const TABLE: TableType = [
  { name: 'row', type: 'str', isIndex: true, values: ['1', '2', '3'] },
  { name: 'v', type: 'float', values: [-10, 0, 10] },
];

// The fills the chart's cells are drawn in, in the order of its cells, with its labels' among them
function chartFills(): string[] {
  const look = chartLookOf(
    { colorAxis: COLOR_AXIS },
    DEFAULT_THEME,
    'light',
    true
  );
  const chart = init(null, echartsTheme(look), {
    renderer: 'svg',
    ssr: true,
    width: 400,
    height: 300,
  });
  chart.setOption(
    heatmapOption(
      {
        columns: ['v'],
        rows: ['1', '2', '3'],
        cells: [
          [0, 0, -10],
          [0, 1, 0],
          [0, 2, 10],
        ],
      },
      {},
      look
    ) as Record<string, unknown>
  );
  const svg = chart.renderToSVGString();
  chart.dispose();
  // ECharts writes a cell's colour as rgb()
  return [...svg.matchAll(/fill="rgb\((\d+),(\d+),(\d+)\)"/g)].map(
    (m) =>
      '#' +
      m
        .slice(1)
        .map((part) => Number(part).toString(16).padStart(2, '0'))
        .join('')
  );
}

// Each cell's heatmap colour in the report's table
function tableColors(): string[] {
  const html = renderToStaticMarkup(
    <MantineProvider forceColorScheme="light" stylesTransform={emotionTransform}>
      <MantineEmotionProvider cache={createCache({ key: 'test' })}>
        <ChartThemeProvider
          value={{
            withColorAxis: { colorAxis: COLOR_AXIS },
            withoutColorAxis: {},
          }}
        >
          <ReportLayoutProvider value>
            <Table table={TABLE} heatmapColumns={['v']} height="100%" />
          </ReportLayoutProvider>
        </ChartThemeProvider>
      </MantineEmotionProvider>
    </MantineProvider>
  );
  return [...html.matchAll(/--report-cell-background:(#[0-9a-f]{6})/g)].map(
    (m) => m[1]!
  );
}

describe('the Graph Heatmap Colors', () => {
  test('run from the low values to the high ones in the Heatmap chart and in the tables alike', () => {
    expect(tableColors()).toEqual([LOW, '#ffffff', HIGH]);
    const cells = chartFills().filter((fill) =>
      [LOW, '#ffffff', HIGH].includes(fill)
    );
    expect(cells).toEqual([LOW, '#ffffff', HIGH]);
  });
});
