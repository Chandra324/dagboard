// @vitest-environment jsdom
// What a screen reader says of the 3D Surface Plot: the description of its columns and values, in
// the chosen language and formats, and the plot as one image it names, with Plotly's layers hidden.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import de from '@microquant/model/core/i18n/catalogs/de.json';
import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LineChartVizWidgetProps } from './config.ts';
import { describeSurface } from './surface-description.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

addLanguage('de', async () => ({ catalog: de }));

// Plotly's chart, which jsdom can't draw, as an element the test can find
vi.mock('react-plotly.js', () => ({
  default: () => <div data-testid="plotly" />,
}));

const { default: SurfacePlot3DWidget } = await import('./widget.tsx');

const SURFACE = {
  xName: 'Strike',
  yName: 'Expiry',
  zName: 'Volatility',
  x: [90, 100, 110],
  y: [30, 60],
  z: [
    [0.25, 1234.5, null],
    [-0.5, NaN, 0.2],
  ],
};

describe('describeSurface', () => {
  afterEach(() => chooseLocale(ENGLISH));

  it('says the Z column over the X and Y columns, how many values each axis has, and the range of Z', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(describeSurface(SURFACE)).toBe(
      '3D surface plot of Volatility over Strike and Expiry.' +
        ' 3 values of Strike and 2 values of Expiry.' +
        ' Volatility ranges from -0.5 to 1,234.5.'
    );
    expect(describeSurface({ ...SURFACE, x: [1], y: [2], z: [[3]] })).toBe(
      '3D surface plot of Volatility over Strike and Expiry.' +
        ' 1 value of Strike and 1 value of Expiry.' +
        ' Volatility ranges from 3 to 3.'
    );
  });

  it('says that the plot has no data when it has no Z value', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(describeSurface({ ...SURFACE, x: [], y: [], z: [] })).toBe('3D surface plot with no data.');
    expect(describeSurface({ ...SURFACE, z: [[null, NaN, null]] })).toBe('3D surface plot with no data.');
  });

  it('is in the chosen language, with its numbers in the chosen formats', async () => {
    await chooseLocale({ language: 'de', formats: null, timeZone: 'UTC' });
    expect(describeSurface(SURFACE)).toBe(
      '3D-Oberflächendiagramm von Volatility über Strike und Expiry.' +
        ' 3 Werte von Strike und 2 Werte von Expiry.' +
        ' Volatility reicht von -0,5 bis 1.234,5.'
    );
    expect(describeSurface({ ...SURFACE, z: [] })).toBe('3D-Oberflächendiagramm ohne Daten.');
  });
});

describe('the 3D Surface Plot for a screen reader', () => {
  let host: HTMLDivElement;
  let root: Root;

  const SERIES = [
    { name: 'x', type: 'int', isIndex: true, values: [1, 2, 1, 2] },
    { name: 'y', type: 'int', isIndex: true, values: [1, 1, 2, 2] },
    { name: 'z', type: 'float', values: [1.5, 2, 3, 4250] },
  ] as AnyColumnType[];

  const props = {
    inputs: { '': SERIES },
    settings: {
      CSS: '',
      'Column Names': [
        ['X', 'x'],
        ['Y', 'y'],
      ],
    },
  } as unknown as LineChartVizWidgetProps;

  beforeEach(async () => {
    globalThis.ResizeObserver = vi.fn(function () {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }) as unknown as typeof ResizeObserver;
    window.matchMedia = vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    act(() => root.unmount());
    host.remove();
    await chooseLocale(ENGLISH);
  });

  const draw = () =>
    act(() =>
      root.render(
        <MantineProvider>
          <SurfacePlot3DWidget {...props} />
        </MantineProvider>
      )
    );

  it('is one image named by its description, with Plotly hidden from it', () => {
    draw();
    const images = host.querySelectorAll('[role="img"]');
    expect(images).toHaveLength(1);
    expect(images[0]!.getAttribute('aria-label')).toBe(
      '3D surface plot of z over x and y. 2 values of x and 2 values of y. z ranges from 1.5 to 4,250.'
    );
    const plotly = host.querySelector('[data-testid="plotly"]')!;
    expect(images[0]!.contains(plotly)).toBe(true);
    expect(plotly.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('says its description again in the language chosen after it was drawn', async () => {
    draw();
    await act(() => chooseLocale({ language: 'de', formats: null, timeZone: 'UTC' }));
    expect(host.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(
      '3D-Oberflächendiagramm von z über x und y. 2 Werte von x und 2 Werte von y. z reicht von 1,5 bis 4.250.'
    );
  });
});
