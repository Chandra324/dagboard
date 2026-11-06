// @vitest-environment jsdom
// What the 3D Surface Plot hands Plotly, which the test stands in for, as the time zone and formats
// chosen in Settings → Language change: it draws again with the axis's times in the new time zone
// and its numbers' separators in the new formats.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { Data, Layout } from 'plotly.js';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LineChartVizWidgetProps } from './config.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The props of each Plotly chart drawn
const drawn: { data: Data[]; layout: Partial<Layout> }[] = [];
vi.mock('react-plotly.js', () => ({
  default: (props: { data: Data[]; layout: Partial<Layout> }) => {
    drawn.push(props);
    return null;
  },
}));

const { default: SurfacePlot3DWidget } = await import('./widget.tsx');

const AT = new Date('2026-01-05T15:30:00Z');
const SERIES = [
  { name: 'x', type: 'datetime', isIndex: true, values: [AT] },
  { name: 'y', type: 'int', isIndex: true, values: [0] },
  { name: 'z', type: 'float', values: [-495.403] },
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

describe('the 3D Surface Plot as the chosen time zone and formats change', () => {
  let host: HTMLDivElement;
  let root: Root;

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
    await chooseLocale({ ...ENGLISH, timeZone: 'UTC' });
    drawn.length = 0;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    act(() => root.unmount());
    host.remove();
    await chooseLocale(ENGLISH);
  });

  it('draws again with its times and separators in the new choice', async () => {
    act(() =>
      root.render(
        <MantineProvider>
          <SurfacePlot3DWidget {...props} />
        </MantineProvider>
      )
    );
    const first = drawn.at(-1)!;
    expect((first.data[0] as { x: unknown[] }).x).toEqual([
      '2026-01-05 15:30:00.000',
    ]);
    expect(first.layout.separators).toBeUndefined();

    await act(() =>
      chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo', formats: 'de-DE' })
    );

    const last = drawn.at(-1)!;
    expect((last.data[0] as { x: unknown[] }).x).toEqual([
      '2026-01-06 00:30:00.000',
    ]);
    expect(last.layout.separators).toBe(',.');
  });
});
