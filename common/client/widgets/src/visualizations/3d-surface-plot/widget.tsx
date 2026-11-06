import { useMemo } from 'react';
import type { Data, Datum, Layout } from 'plotly.js';
import Plot from 'react-plotly.js';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';

import { useChartLook } from '../../shared/chart-theme.ts';
import type { LineChartVizWidgetProps } from './config.ts';
import { useSurfaceDescription } from './surface-description.ts';
import { useElementSize } from './plot-size.ts';
import { plotSeparators, surfaceGrid } from './surface-grid.ts';

/**
 * The contours a trace takes, of whichever kinds of trace have them, in the Plotly types the widget
 * is compiled with. Some of them type a trace's contours only as a contour plot's, which have no
 * axes, so a surface's contours are typed alongside those.
 */
type TraceContours =
  Data extends infer Trace
    ? Trace extends { contours?: infer Contours }
      ? unknown extends Contours
        ? never
        : NonNullable<Contours>
      : never
    : never;

/** A surface's contours along z, which this widget sets. */
type SurfaceContours = TraceContours & {
  z: {
    show: boolean;
    usecolormap: boolean;
    highlightcolor: string;
    project: { z: boolean };
  };
};

export default function SurfacePlot3DWidget({
  inputs: { '': series },
  settings: { 'Column Names': columnNames },
}: LineChartVizWidgetProps) {
  const look = useChartLook();
  // Its times show in the chosen time zone and its numbers in the chosen formats, so it draws
  // again when either changes
  const { timeZone, formats, language } = useLocaleChoice();
  // The card's size, which the plot takes whenever it changes
  const [box, size] = useElementSize();

  const xColName = useMemo(
    () => String(columnNames.find((tuple) => tuple[0] === 'X')?.[1] ?? ''),
    [columnNames]
  );
  const yColName = useMemo(
    () => String(columnNames.find((tuple) => tuple[0] === 'Y')?.[1] ?? ''),
    [columnNames]
  );
  const {
    x: xVals,
    y: yVals,
    z: zVals,
    zName,
  } = useMemo(
    () => surfaceGrid(series, xColName, yColName),
    // surfaceGrid reads the time zone itself
    [series, xColName, yColName, timeZone]
  );

  const trace: Data = useMemo(() => {
    // The contours along z, in the color scale's colors and projected onto the floor, with the one
    // under the pointer highlighted
    const contours: SurfaceContours = {
      z: {
        show: true,
        usecolormap: true,
        highlightcolor: '#42f462',
        project: { z: true },
      },
    };
    return {
      type: 'surface' as const,
      z: zVals,
      x: xVals as Datum[],
      y: yVals as Datum[],
      contours,
      showscale: true,
      // The color axis's colors, evenly spaced from low to high
      colorscale: look.colorAxis.map((color, i, colors): [number, string] => [
        i / Math.max(colors.length - 1, 1),
        color,
      ]),
      colorbar: {
        tickfont: {
          color: look.text,
          family: look.fontFamily,
        },
      },
    };
  }, [xVals, yVals, zVals, look]);

  const layout: Partial<Layout> = useMemo(
    () => ({
      title: {
        font: {
          color: look.text,
          family: look.fontFamily,
        },
      },
      colorbar: {
        color: look.text,
        title: {
          font: {
            color: look.text,
            family: look.fontFamily,
          },
        },
        font: {
          color: look.text,
          family: look.fontFamily,
        },
      },
      separators: plotSeparators(),
      // Plotly measures the card itself only until the card's size is known
      ...(size ? { autosize: false, ...size } : { autosize: true }),
      scene: {
        xaxis: {
          color: look.text,
          title: {
            text: xColName,
            font: {
              color: look.text,
              family: look.fontFamily,
            },
          },
        },
        yaxis: {
          color: look.text,
          title: {
            text: yColName,
            font: {
              color: look.text,
              family: look.fontFamily,
            },
          },
        },
        zaxis: {
          color: look.text,
          title: {
            text: zName,
            font: {
              color: look.text,
              family: look.fontFamily,
            },
          },
        },
        camera: {
          eye: { x: 1.8, y: 1.8, z: 1.8 },
        },
      },
      //   margin: { l: 40, r: 40, b: 40, t: 60 },
      margin: { l: 0, r: 0, b: 0, t: 0 },
      paper_bgcolor: look.background,
    }),
    // plotSeparators reads the formats and language itself
    [look, xColName, yColName, zName, size, formats, language]
  );

  // What a screen reader says of the plot, in place of Plotly's canvas and layers
  const description = useSurfaceDescription({
    xName: xColName,
    yName: yColName,
    zName,
    x: xVals,
    y: yVals,
    z: zVals,
  });

  return (
    <div ref={box} role="img" aria-label={description} style={{ width: '100%', height: '100%' }}>
      <div aria-hidden="true" style={{ width: '100%', height: '100%' }}>
        <Plot
          data={[trace]}
          layout={layout}
          // Plotly 4 shows a button that sends the chart's data to its cloud
          config={{ showSendToCloud: false }}
          style={{ width: '100%', height: '100%' }}
        />
      </div>
    </div>
  );
}
