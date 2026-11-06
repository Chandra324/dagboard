// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';

import CustomSparkline, { sparklineRange, sparklineValues } from './CustomSparkline.tsx';

afterEach(() => {
  vi.restoreAllMocks();
});

function draw(
  data: string,
  variant: 'sparkline' | 'sparkbar',
  color?: string
): SVGSVGElement {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <CustomSparkline data={data} variant={variant} color={color} />
  );
  return container.querySelector('svg')!;
}

const titles = (svg: SVGSVGElement) =>
  [...svg.querySelectorAll('title')].map((title) => title.textContent);

// The lines across the plot: at zero and the x axis's
const lines = (svg: SVGSVGElement) =>
  [...svg.querySelectorAll(':scope > path:not([fill])')].map((line) => [
    line.getAttribute('d'),
    line.getAttribute('stroke'),
  ]);

test('reads the numbers of a serialized array, with null for what is not one', () => {
  expect(sparklineValues('[1, 2.5, -3]')).toEqual([1, 2.5, -3]);
  expect(sparklineValues('[1, null, "2"]')).toEqual([1, null, null]);
  expect(sparklineValues('')).toEqual([]);
  expect(sparklineValues('{"a": 1}')).toEqual([]);
});

test('draws a line from the lowest value to the highest, over its area down to the bottom when all are positive', () => {
  const svg = draw('[1, 3, 2]', 'sparkline');
  expect(svg.getAttribute('width')).toBe('120');
  expect(svg.getAttribute('height')).toBe('20');
  expect(svg.getAttribute('role')).toBe('img');
  expect(svg.getAttribute('aria-label')).toBe('3 values, from 1 to 3');
  // The x axis keeps 1% of the values' range clear on each side, as Highcharts' did
  const [area, line] = [...svg.querySelectorAll('g path')];
  expect(line!.getAttribute('d')).toBe('M1.18 18 L60 2 L118.82 10');
  expect(line!.getAttribute('stroke')).toBe('#2caffe');
  expect(area!.getAttribute('d')).toBe(
    'M1.18 18 L60 2 L118.82 10 L118.82 18 L1.18 18 Z'
  );
  expect(area!.getAttribute('fill-opacity')).toBe('0.25');
  expect(svg.querySelectorAll('circle')).toHaveLength(3);
  expect(titles(svg)).toEqual(['1', '3', '2']);
  // The x axis's line along the bottom, and no line at zero, which is out of range
  expect(lines(svg)).toEqual([['M0 18.5 L120 18.5', '#333333']]);
  expect(svg.querySelector('image, foreignObject, canvas')).toBeNull();
});

test('breaks the line at a missing value, and leaves out the dots where the values are close together', () => {
  const svg = draw('[1, null, 2, 3]', 'sparkline', '#2F8F94');
  const segments = [...svg.querySelectorAll('path[fill="none"]')];
  expect(segments.map((line) => line.getAttribute('d'))).toEqual([
    'M1.18 18',
    'M79.61 10 L118.82 2',
  ]);
  expect(segments[0]!.getAttribute('stroke')).toBe('#2F8F94');
  expect(titles(svg)).toEqual(['1', '2', '3']);

  // 60 values are less than 2 pixels apart
  const dense = draw(
    JSON.stringify(Array.from({ length: 60 }, (_, i) => i)),
    'sparkline'
  );
  expect(dense.querySelectorAll('circle')).toHaveLength(0);
  expect(
    draw(
      JSON.stringify(Array.from({ length: 50 }, (_, i) => i)),
      'sparkline'
    ).querySelectorAll('circle')
  ).toHaveLength(50);
});

test('draws bars from zero with their ends rounded, a negative one in dark red, with a border where they are far enough apart', () => {
  const svg = draw('[2, -1, 1]', 'sparkbar', '#2F8F94');
  const bars = [...svg.querySelectorAll('path[fill]')];
  expect(bars.map((bar) => bar.getAttribute('fill'))).toEqual([
    '#2F8F94',
    '#910000',
    '#2F8F94',
  ]);
  // Zero is a third of the way up from -1 to 2, at 2 + 16 * 2 / 3
  expect(bars[0]!.getAttribute('d')).toBe(
    'M11.03 12.67 L11.03 5 A3 3 0 0 1 14.03 2 L27.03 2 A3 3 0 0 1 30.03 5 L30.03 12.67 Z'
  );
  expect(bars[1]!.getAttribute('d')).toBe(
    'M50.5 12.67 L50.5 15 A3 3 0 0 0 53.5 18 L66.5 18 A3 3 0 0 0 69.5 15 L69.5 12.67 Z'
  );
  expect(bars[0]!.getAttribute('stroke')).toBe('silver');
  expect(titles(svg)).toEqual(['2', '-1', '1']);
  expect(lines(svg)).toEqual([
    ['M0 12.5 L120 12.5', '#e6e6e6'],
    ['M0 18.5 L120 18.5', '#333333'],
  ]);

  // On a dark row, the scheme's own: a lighter red, and lines that show on it
  expect(bars[1]!.getAttribute('style')).toBe(
    'fill:light-dark(#910000, var(--mantine-color-red-5))'
  );
  expect(
    [...svg.querySelectorAll(':scope > path:not([fill])')].map((line) =>
      line.getAttribute('style')
    )
  ).toEqual([
    'stroke:light-dark(#e6e6e6, var(--mantine-color-dark-4))',
    'stroke:light-dark(#333333, var(--mantine-color-dark-1))',
  ]);
  expect(bars[0]!.getAttribute('style')).toBeNull();

  const dense = draw(
    JSON.stringify(Array.from({ length: 200 }, (_, i) => i + 1)),
    'sparkbar'
  );
  expect(dense.querySelector('path[fill]')!.getAttribute('stroke')).toBe(
    'none'
  );
});

test('draws nothing for a blank cell or one that is not JSON', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const data of ['', '[]', 'null', 'not json']) {
    const svg = draw(data, 'sparkline');
    expect(svg.getAttribute('aria-label')).toBe('No values');
    expect(svg.children).toHaveLength(0);
  }
  expect(error).toHaveBeenCalledTimes(1);
});

test('finds the range of a long series, which Math.min(...values) runs out of stack on', () => {
  // Far more values than the stack holds arguments. Drawing them all took over 5 s, so
  // this tests the range the drawing's label and scale come from.
  const values = Array.from({ length: 1_000_000 }, (_, i) =>
    i % 7 === 3 ? null : i - 500_000
  );
  expect(sparklineRange(values)).toEqual([-500_000, 499_999]);
  expect(sparklineRange([null, null])).toEqual([Infinity, -Infinity]);
});
