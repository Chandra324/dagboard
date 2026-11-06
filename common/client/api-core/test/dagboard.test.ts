// cleanDagboard, which DagboardRepository.get applies as studio's cleanDagboard does.

import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import { describe, expect, it } from 'vitest';
import { cleanDagboard } from '../src/dagboard.ts';
import { CLEAN_DAGBOARD, DAG, floats, STALE_DAGBOARD } from '../src/contract/values.ts';

describe('cleanDagboard', () => {
  it('drops arcs and default values that refer to a node the dagboard lacks', () => {
    expect(cleanDagboard(STALE_DAGBOARD)).toEqual(CLEAN_DAGBOARD);
  });

  it('leaves the dagboard it is given unchanged', () => {
    const copy = structuredClone(STALE_DAGBOARD);
    cleanDagboard(STALE_DAGBOARD);
    expect(STALE_DAGBOARD).toEqual(copy);
  });

  it('drops arcs from an output slot or into an input slot the nodes lack', () => {
    const dagboard: DagboardJson = {
      dag: {
        ...DAG,
        arcs: [
          ...DAG.arcs!,
          { source: { nodeId: 1, slotKey: 'gone' }, target: { nodeId: 2, slotKey: 'x' } },
          { source: { nodeId: 1, slotKey: '' }, target: { nodeId: 2, slotKey: 'gone' } },
          { source: { nodeId: 1 }, target: { nodeId: 2, slotKey: 'x' } },
        ],
      },
    };
    expect(cleanDagboard(dagboard).dag?.arcs).toEqual(DAG.arcs);
  });

  it("drops default values for slots the node doesn't output, and entries left empty", () => {
    const dagboard: DagboardJson = {
      dag: DAG,
      defaultValues: {
        '1': { items: [...floats('', 1).items!, ...floats('gone', 2).items!] },
        '2': floats('gone', 3),
        '-1': floats('alias', 4),
      },
    };
    expect(cleanDagboard(dagboard).defaultValues).toEqual({ '1': floats('', 1) });
  });

  it('keeps arcs between widgets, and drops those into a passthrough node, as studio does', () => {
    const widget = { inputs: [{ name: 'x' }], outputs: [{ name: '' }] };
    const dagboard: DagboardJson = {
      dag: {
        nodes: { '1': { widget }, '2': { widget }, '3': { passthrough: { inputs: [{ name: 'x' }] } } },
        arcs: [
          { source: { nodeId: 1, slotKey: '' }, target: { nodeId: 2, slotKey: 'x' } },
          { source: { nodeId: 2, slotKey: '' }, target: { nodeId: 3, slotKey: 'x' } },
        ],
      },
    };
    expect(cleanDagboard(dagboard).dag?.arcs).toEqual([{ source: { nodeId: 1, slotKey: '' }, target: { nodeId: 2, slotKey: 'x' } }]);
  });

  it('leaves a dagboard without nodes as it is', () => {
    const dagboard: DagboardJson = { defaultValues: { '1': floats('', 1) }, tabs: [] };
    expect(cleanDagboard(dagboard)).toBe(dagboard);
  });
});
