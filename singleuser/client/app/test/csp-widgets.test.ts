// The CSP check (browser/csp.ts) puts every default widget on its dagboard, feeding each of its
// inputs, so that each draws under the CSP.
import type { WidgetKind } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { defaultWidgets } from '@microquant/widgets';
import { describe, expect, it } from 'vitest';
import { INPUTS, VISUALIZATIONS } from '../browser/csp-widgets.ts';

const configs = (kind: WidgetKind) =>
  defaultWidgets.map(({ config }) => config).filter((config) => config.kind === kind);
const types = (widgets: { subType: string }[]) => widgets.map(({ subType }) => subType).sort();

describe("the CSP check's dagboard", () => {
  it('has every input widget once, with selections or a record where it takes them', () => {
    expect(types(INPUTS)).toEqual(types(configs('input')));
    for (const { subType, selections, record } of INPUTS) {
      const config = configs('input').find((c) => c.subType === subType)!;
      expect(config.inputs.map(({ name }) => name)).toEqual(selections ? ['Selections'] : record ? ['Record'] : []);
    }
  });

  it('has every visualization once, with something feeding each of its inputs', () => {
    expect(types(VISUALIZATIONS)).toEqual(types(configs('visualization')));
    for (const { subType, inputs } of VISUALIZATIONS) {
      const config = configs('visualization').find((c) => c.subType === subType)!;
      expect(Object.keys(inputs).sort(), subType).toEqual(config.inputs.map(({ name }) => name).sort());
    }
  });
});
