// @vitest-environment jsdom
// What a brick's results render again: the widgets of the nodes they change, not every
// widget on the dagboard, so that a dagboard of many bricks computes without the page stuttering.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  container,
  renderPage,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act, lazy } from 'react';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import unknownWidgets from '@microquant/model/dashboards/utils/converters/dashboard-converter/mocks/lossless/unknown-widgets.json';
import { createWidgetRegistry } from '@microquant/model/dashboards/widgets/WidgetRegistry';
import { describe, expect, it } from 'vitest';

import { fakeComputeStream } from '../core/backend/fake-compute-stream.ts';
import useLayoutStore from '../core/hooks/useLayoutStore.ts';
import { defaultWidgets } from './widgets/widgetRegistry.ts';

const STR = { type: 'str', container: 'scalar' } as const;
const text = (value: string) => ({ scalar: { string: value } });

describe("a brick's results", () => {
  it.each([['view'], ['layout']] as const)(
    'render again only the widgets of the nodes they change, in %s mode',
    async (mode) => {
      // How many times each of the dagboard's own widgets drew: the Colour input (node 1) and the
      // Sankey chart (node 3)
      const renders = { picker: 0, sankey: 0 };
      const widgets = createWidgetRegistry([
        ...defaultWidgets,
        {
          config: {
            kind: 'input',
            subType: 'Color Picker',
            icon: 'tabler:palette',
            inputs: [],
            outputs: [{ name: 'color', ...STR }],
            settings: [],
          },
          Component: lazy(async () => ({
            default: ({ outputs }) => {
              renders.picker += 1;
              return <span>Picked {outputs.color}</span>;
            },
          })),
        },
        {
          config: {
            kind: 'visualization',
            subType: 'Sankey Chart',
            icon: 'tabler:chart-sankey',
            inputs: [{ name: 'flows', ...STR }],
            outputs: [{ name: 'selected', ...STR }],
            settings: [],
            layout: { col: 0, row: 0, w: 6, h: 3 },
          },
          Component: lazy(async () => ({
            default: ({ inputs }) => {
              renders.sankey += 1;
              return <span>Sankey of {inputs.flows}</span>;
            },
          })),
        },
      ]);
      const dagboard = unknownWidgets as unknown as DagboardJson;
      const { computeStream, calls } = fakeComputeStream();
      await renderPage({ computeStream }, { dagboard, widgets });
      if (mode === 'layout') {
        act(() => useLayoutStore.getState().setDashboardEditMode('layout'));
      }
      await waitForPage(() => expect(calls).toHaveLength(1));
      act(() =>
        calls[0]!.send(
          { computationUuid: 'c-1' },
          {
            results: {
              id: 3,
              inputs: { items: [{ name: 'flows', value: text('red!') }] },
            },
          }
        )
      );
      await waitForPage(() =>
        expect(container.textContent).toContain('Sankey of red!')
      );
      const before = { ...renders };

      // The Text Output's input, and the brick's own results, neither of which the chart or the
      // input shows
      act(() =>
        calls[0]!.send(
          {
            results: {
              id: 2,
              inputs: {
                items: [
                  { name: 'text', value: text('red') },
                  { name: 'suffix', value: text('!') },
                ],
              },
              results: { items: [{ name: '', value: text('red!') }] },
            },
          },
          {
            results: {
              id: 5,
              inputs: { items: [{ name: '', value: text('north') }] },
            },
          }
        )
      );
      await waitForPage(() => expect(container.textContent).toContain('north'));
      act(() => calls[0]!.end());
      await waitForPage(() =>
        expect(document.getElementById('finished-computing')).not.toBeNull()
      );

      expect(renders).toEqual(before);
    }
  );
});
