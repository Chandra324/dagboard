import { describe, expect, it } from 'vitest';
import type {
  Edge,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';

import { clearSelectionLabel, emptyInputOf, failedBrickOf } from './failed-brick.ts';

const brick = (functionId: string) =>
  ({ type: 'function', functionId, inputs: [], outputs: [], settings: [] }) as NodeType;
const chart = (label: string) =>
  ({ type: 'vizWidget', label, subType: 'Line Chart', inputs: [], outputs: [], settings: [], layouts: {} }) as unknown as NodeType;
const edge = (source: number, target: number, sourceVariableName = '', targetVariableName = ''): Edge => ({
  sourceNodeId: source,
  sourceVariableName,
  targetNodeId: target,
  targetVariableName,
});

// CO2 at Mauna Loa: the series (4) and the first chart's range (7) feed the decomposition (10),
// whose outputs the two charts below show (11 and 12)
const nodesById: Record<number, NodeType> = {
  4: brick('microquant/brickutils/series.filter'),
  7: chart('CO2 (ppm)'),
  10: brick('microquant/examples/stats.seasonal_decomposition'),
  11: chart('The range selected above'),
  12: chart('Its seasonal cycle'),
};
const edges = [
  edge(4, 7),
  edge(4, 10, '', 'ts'),
  edge(7, 10, 'Selected Range', 'selected'),
  edge(10, 11, 'trend'),
  edge(10, 12, 'cycle'),
];
const tooShort = { code: 'COMPUTATION_ERROR', msg: 'ValueError: too short (line 49 in x)' };
const parent = { code: 'PARENT_ERROR', msg: 'PARENT_ERROR' };

describe('failedBrickOf', () => {
  it('names the brick whose error a widget has as a PARENT_ERROR, and the range it reads', () => {
    const failed = failedBrickOf(11, nodesById, edges, { 10: { error: tooShort }, 11: { error: parent }, 12: { error: parent } });
    expect(failed).toEqual({
      nodeId: 10,
      name: expect.stringContaining('seasonal_decomposition'),
      error: tooShort,
      selection: { widgetId: 7, output: 'Selected Range' },
    });
    expect(clearSelectionLabel(failed!.selection!)).toBe('Reset zoom');
  });

  it('goes up past the nodes that failed only for their parents', () => {
    const failed = failedBrickOf(11, { ...nodesById, 13: brick('examples/x') }, [...edges.filter(({ targetNodeId }) => targetNodeId !== 11), edge(10, 13), edge(13, 11)], {
      10: { error: tooShort },
      13: { error: parent },
      11: { error: parent },
    });
    expect(failed?.nodeId).toBe(10);
  });

  it('has no selection for a brick that reads none, and nothing where no ancestor failed', () => {
    expect(failedBrickOf(7, nodesById, edges, { 4: { error: tooShort }, 7: { error: parent } })).toMatchObject({ nodeId: 4, selection: undefined });
    expect(failedBrickOf(11, nodesById, edges, { 11: { error: parent } })).toBeUndefined();
  });

  it('names the input whose empty value a brick needed, as a MISSING_INPUT from it says', () => {
    const input = (label: string) => ({ type: 'inpWidget', label, subType: 'Date Range Picker', inputs: [], outputs: [], settings: [] }) as unknown as NodeType;
    const missing = (source: string) => ({
      code: 'MISSING_INPUT',
      msg: 'Input field "start_date" is required but no value was passed from node "2" field "from_date"',
      details: { source, source_key: 'from_date', input_key: 'start_date' },
    });
    const nodes = { ...nodesById, 2: input('Period'), 3: input(' ') };
    expect(failedBrickOf(11, nodes, [...edges, edge(2, 10, 'from_date', 'start')], { 10: { error: missing('2') }, 11: { error: parent } })).toMatchObject({
      nodeId: 10,
      emptyInput: 'Period',
    });
    // From a brick, an input with no label, or a node the dagboard doesn't have, the error stays as it is
    expect(emptyInputOf(missing('4'), nodes)).toBeUndefined();
    expect(emptyInputOf(missing('3'), nodes)).toBeUndefined();
    expect(emptyInputOf(missing('99'), nodes)).toBeUndefined();
    expect(emptyInputOf({ ...tooShort, details: { source: '2' } }, nodes)).toBeUndefined();
    expect(failedBrickOf(11, nodesById, edges, { 10: { error: tooShort }, 11: { error: parent } })?.emptyInput).toBeUndefined();
  });

  it('calls clearing another output Clear selection', () => {
    expect(clearSelectionLabel({ widgetId: 1, output: 'Selected Row' })).toBe('Clear selection');
  });
});
