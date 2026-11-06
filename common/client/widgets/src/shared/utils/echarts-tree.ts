// The Sunburst Chart's and the Tree Map's nodes on ECharts: the converters' flat nodes
// (table-converter.ts) nested as ECharts takes them, each in the color Highcharts gave it, and the
// text color that reads on it.
import { color as colors } from 'echarts/core';

import { formatChartNumber } from './chart-utils.ts';

/** A node as the converters give it: its id, its parent's, or '' for a top one, and its value. */
export interface FlatNode {
  id: string;
  parent: string;
  name: string;
  value?: number;
  custom?: {
    valueColName?: string;
    colorValueColName?: string;
    colorValue?: number;
  };
}

/** A node in a tree, with its level, from 1 for a top one, its color and its children. */
export interface TreeNode {
  node: FlatNode;
  level: number;
  color: string;
  children: TreeNode[];
}

/** How a tree's nodes take their colors, as Highcharts' levels set them. */
interface TreeColoring {
  /** The palette, whose first color is the series' own. */
  palette: readonly string[];
  /** Whether a level's nodes each take the palette's color at their place in the data. */
  byPoint: (level: number) => boolean;
  /**
   * How far a level's nodes brighten their parent's color, from none for the first child to almost
   * this for the last, or none.
   */
  brightness: (level: number) => number | undefined;
}

/** A color brightened as Highcharts does: `alpha` of the full scale added to each channel. */
export function brighten(color: string, alpha: number): string {
  const rgba = colors.parse(color);
  if (!rgba || !alpha) return color;
  const step = Math.trunc(alpha * 255);
  return colors.stringify(
    [
      ...rgba
        .slice(0, 3)
        .map((channel) => Math.min(Math.max(channel + step, 0), 255)),
      rgba[3]!,
    ],
    'rgba'
  );
}

/** The text color that reads on `color`, black or white, as Highcharts' `contrast` picks it. */
export function contrastOf(color: string): '#000000' | '#ffffff' {
  const rgba = colors.parse(color);
  if (!rgba) return '#000000';
  const [r, g, b] = rgba.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) > (luminance + 0.05) / 0.05
    ? '#ffffff'
    : '#000000';
}

/**
 * The flat nodes nested by their parents, in their order, each in its color: the palette's at its
 * place in the data where its level colors by point, else its parent's, brightened by its place
 * among its siblings, and the series' own at the top. A node whose parent is missing is left out.
 */
export function treeOf(
  data: readonly FlatNode[],
  { palette, byPoint, brightness }: TreeColoring
): TreeNode[] {
  const children = new Map<string, { node: FlatNode; index: number }[]>();
  data.forEach((node, index) => {
    const siblings = children.get(node.parent) ?? [];
    siblings.push({ node, index });
    children.set(node.parent, siblings);
  });
  const seriesColor = palette[0] ?? '#2caffe';
  const nest = (
    parent: string,
    level: number,
    parentColor: string,
    seen: Set<string>
  ): TreeNode[] => {
    const siblings = children.get(parent) ?? [];
    return siblings.flatMap(({ node, index }, place) => {
      // A node that is its own ancestor would nest for ever
      if (seen.has(node.id)) return [];
      const variation = brightness(level);
      const color = byPoint(level)
        ? palette[index % palette.length]!
        : variation && place
          ? brighten(parentColor, variation * (place / siblings.length))
          : parentColor;
      return [
        {
          node,
          level,
          color,
          children: nest(node.id, level + 1, color, new Set(seen).add(node.id)),
        },
      ];
    });
  };
  return nest('', 1, seriesColor, new Set());
}

/**
 * A tooltip's lines for a node, as HTML: its name, its value and its color value, if any, in the
 * charts' number format, as a parent's value, the sum of its children's, needs.
 */
export function nodeTooltip(
  { node }: TreeNode,
  value: number | undefined,
  encode: (text: string) => string
): string {
  const lines = [`<b>${encode(node.name)}</b>`];
  const { valueColName, colorValueColName, colorValue } = node.custom ?? {};
  if (value !== undefined) {
    const shown = encode(formatChartNumber(value));
    lines.push(
      valueColName ? `<b>${encode(valueColName)}:</b> ${shown}` : shown
    );
  }
  if (colorValueColName && colorValue != null)
    lines.push(
      `<b>${encode(colorValueColName)}:</b> ${encode(formatChartNumber(colorValue))}`
    );
  return lines.join('<br/>');
}
