// @vitest-environment jsdom
// Clearing a selection that a failed brick reads: a widget's own reset clears the output it's for,
// such as a chart's Reset zoom for its range, and any other output is set back to empty.
import { act } from 'react';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import {
  SelectionResetsProvider,
  ViewStateKeyProvider,
  useSelectionReset,
} from '@microquant/widgets/shared/view-state.ts';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useClearSelection, type Selection } from './failed-brick.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// A line chart (7) with its three click outputs and its range
const output = (name: string): NamedVariable =>
  ({ name, type: 'float', container: 'series' }) as NamedVariable;
const state = vi.hoisted(() => ({
  update: undefined as undefined | ((id: number, values: unknown) => void),
}));
vi.mock('../providers/DagboardProvider/DagboardProvider.tsx', () => ({
  useDagboardContext: (selector: (s: unknown) => unknown) =>
    selector({
      nodesById: {
        7: {
          type: 'vizWidget',
          outputs: [output('Selected Range'), output('Selected Point')],
        } as unknown as NodeType,
      },
      widgetValuesById: {
        7: [
          { ...output('Selected Range'), value: [] },
          { ...output('Selected Point'), value: [{ name: 'A', type: 'float', values: [2] }] },
        ],
      },
      updateInputWidgetValue: state.update,
    }),
}));

let unmount: (() => void) | undefined;
afterEach(() => {
  unmount?.();
  unmount = undefined;
});

/** Clears `selection` in a dagboard whose chart 7 registered `resetZoom` for its range. */
function clear(selection: Selection, resetZoom: () => void) {
  const resets = new Map<string, () => void>();
  let clearSelection: ((selection: Selection) => void) | undefined;
  function Chart() {
    useSelectionReset(resetZoom, ['Selected Range']);
    return null;
  }
  function Banner() {
    clearSelection = useClearSelection();
    return null;
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() =>
    root.render(
      <SelectionResetsProvider value={resets}>
        <ViewStateKeyProvider value="7">
          <Chart />
        </ViewStateKeyProvider>
        <Banner />
      </SelectionResetsProvider>
    )
  );
  unmount = () => act(() => root.unmount());
  act(() => clearSelection!(selection));
}

describe('useClearSelection', () => {
  it("resets a chart's zoom for its range", () => {
    const resetZoom = vi.fn();
    state.update = vi.fn();
    clear({ widgetId: 7, output: 'Selected Range' }, resetZoom);
    expect(resetZoom).toHaveBeenCalledOnce();
    expect(state.update).not.toHaveBeenCalled();
  });

  it("empties a chart's clicked point, keeping its zoom", () => {
    const resetZoom = vi.fn();
    state.update = vi.fn();
    clear({ widgetId: 7, output: 'Selected Point' }, resetZoom);
    expect(resetZoom).not.toHaveBeenCalled();
    expect(state.update).toHaveBeenCalledWith(7, [
      { ...output('Selected Range'), value: [] },
      { ...output('Selected Point'), value: generateDefault('float', 'series') },
    ]);
  });
});
