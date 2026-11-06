// The dagboards' pictures: a save after a compute of the dagboard's DAG keeps the picture of
// its first chart, drawn from the values the computes gave it, streamed or not. A save with no
// compute, after a compute of another DAG, or of a dagboard whose charts got no values, keeps none,
// and a picture that can't be kept doesn't fail the save, which keeps its options and answer.
import type { Backend, DagCompute, DagboardRepository, Snapshots } from '@microquant/api-core';
import { withPreviews } from '@microquant/app-shell/home/previews.ts';
import { dagboardPreview } from '@microquant/app-shell/preview.ts';
import type { DAGJson, NodeResultsJson, StreamedNodeResultsJson } from '@microquant/contracts/shared/dag';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import type { ValueJson } from '@microquant/contracts/shared/wire_types';
import { describe, expect, it, vi } from 'vitest';

const REF = { org: '_root', bucket: '_private', id: 'Doubling' };
const SERIES: ValueJson = {
  series: {
    index: { dimensions: [{ name: 'timestamp', size: 3, values: { timestamps: { items: ['2025-01-01T00:00:00Z', '2025-01-02T00:00:00Z', '2025-01-03T00:00:00Z'] } } }] },
    values: { doubles: { items: [3, 1, 2] } },
  },
};

/**
 * A brick with a fixed input, and a line chart of what it gives, as a compute sends them: an input
 * with no fixture may have a null one, and a fixture's fields may come in another order.
 */
const COMPUTED: DAGJson = {
  nodes: {
    1: {
      function: {
        functionId: '_root.lib/doubling',
        inputs: [
          { name: 'y', spec: { fixture: null as unknown as undefined } },
          { name: 'x', spec: { fixture: { series: { values: { doubles: { items: [2] } }, index: { dimensions: [] } } } } },
        ],
      },
    },
    2: { widget: { inputs: [{ name: 'data' }] } },
  },
  arcs: [{ source: { nodeId: 1 }, target: { nodeId: 2, slotKey: 'data' } }],
};

/** The dagboard, whose DAG spells the brick out with more fields than a compute sends. */
const DAGBOARD: DagboardJson = {
  tabs: [{ name: 'Overview', outputPanels: [{ visualizationWidgets: [{ widget: { id: 2, widgetSubtype: 'Line Chart' }, layoutByLayoutmode: { 1: { row: 0, column: 0 } } }] }] }],
  dag: {
    nodes: {
      1: {
        function: {
          functionId: '_root.lib/doubling',
          inputs: [
            { name: 'x', spec: { fixture: { series: { index: { dimensions: [] }, values: { doubles: { items: [2] } } } }, defaultValue: { scalar: { float: 1 } } } },
            { name: 'y', spec: {} },
          ],
          timeoutMilliseconds: 1000,
        },
      },
      2: { widget: { inputs: [{ name: 'data' }] } },
    },
    arcs: COMPUTED.arcs,
  },
};

const CHART: NodeResultsJson = { id: 2, inputs: { items: [{ name: '', value: SERIES }] } };
const BRICK: NodeResultsJson = { id: 1, results: { items: [{ name: '', value: SERIES }] } };
const SVG = dagboardPreview(DAGBOARD, { results: [CHART] })!.svg;

/** A backend whose computes answer `results`, and whose snapshots keep the pictures in `kept`. */
function fakeBackend(results: NodeResultsJson[], keep?: Snapshots['keepPreview']) {
  const kept = new Map<string, string>();
  const put = vi.fn<DagboardRepository['put']>(async () => undefined);
  const dagCompute: Partial<DagCompute> = {
    compute: async () => ({ results }),
    computeStream: () => ({
      async *[Symbol.asyncIterator]() {
        yield { computationUuid: 'c1' } satisfies StreamedNodeResultsJson;
        for (const it of results) {
          yield { results: it };
        }
      },
    }),
  };
  const snapshots: Partial<Snapshots> = { keepPreview: keep ?? (async ({ id }, svg) => void kept.set(id, svg)) };
  const backend = withPreviews({ dagCompute, dagboardRepository: { put }, snapshots } as unknown as Backend);
  return { backend, kept, put };
}

/** Reads the stream to its end. */
async function drain(stream: AsyncIterable<unknown>) {
  const items = stream[Symbol.asyncIterator]();
  while (!(await items.next()).done);
}

describe("a dagboard's picture", () => {
  it("is kept by a save after a compute of the dagboard's DAG, from what the chart was given", async () => {
    const { backend, kept, put } = fakeBackend([BRICK, CHART]);
    await backend.dagCompute.compute({ dag: COMPUTED });
    await backend.dagboardRepository.put(REF, DAGBOARD, {});
    expect(put).toHaveBeenCalledWith(REF, DAGBOARD, {});
    expect(kept).toEqual(new Map([['Doubling', SVG]]));
  });

  it('is kept after a streamed compute, which yields what it gets as it did', async () => {
    const { backend, kept } = fakeBackend([BRICK, CHART]);
    const items: StreamedNodeResultsJson[] = [];
    for await (const item of backend.dagCompute.computeStream({ dag: COMPUTED })) {
      items.push(item);
    }
    expect(items).toEqual([{ computationUuid: 'c1' }, { results: BRICK }, { results: CHART }]);
    await backend.dagboardRepository.put(REF, DAGBOARD, {});
    expect(kept.get('Doubling')).toBe(SVG);
  });

  it("isn't kept by a save with no compute, after a compute of another DAG, or when no chart got values", async () => {
    const none = fakeBackend([BRICK, CHART]);
    await none.backend.dagboardRepository.put(REF, DAGBOARD, {});
    expect(none.kept.size).toBe(0);

    // Another brick, or the same with another fixed input
    const other = fakeBackend([BRICK, CHART]);
    await drain(other.backend.dagCompute.computeStream({ dag: { ...COMPUTED, nodes: { ...COMPUTED.nodes, 1: { function: { functionId: '_root.lib/halving' } } } } }));
    await other.backend.dagboardRepository.put(REF, DAGBOARD, {});
    const refixed = { ...COMPUTED, nodes: { ...COMPUTED.nodes, 1: { function: { functionId: '_root.lib/doubling', inputs: [{ name: 'x', spec: { fixture: { scalar: { float: 3 } } } }] } } } };
    await other.backend.dagCompute.compute({ dag: refixed });
    await other.backend.dagboardRepository.put(REF, DAGBOARD, {});
    expect(other.kept.size).toBe(0);

    const empty = fakeBackend([BRICK]);
    await empty.backend.dagCompute.compute({ dag: COMPUTED });
    await empty.backend.dagboardRepository.put(REF, DAGBOARD, {});
    expect(empty.kept.size).toBe(0);
  });

  it("starts over at a compute of another DAG, so a save doesn't draw from another dagboard's values", async () => {
    const { backend, kept } = fakeBackend([BRICK, CHART]);
    await backend.dagCompute.compute({ dag: COMPUTED });
    await backend.dagCompute.compute({ dag: { nodes: { 1: { function: { functionId: '_root.lib/halving' } } } } });
    await backend.dagboardRepository.put(REF, DAGBOARD, {});
    expect(kept.size).toBe(0);
  });

  it("doesn't fail the save when it can't be kept", async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { backend, put } = fakeBackend([BRICK, CHART], async () => {
      throw new Error('the store is closed');
    });
    await backend.dagCompute.compute({ dag: COMPUTED });
    await expect(backend.dagboardRepository.put(REF, DAGBOARD, {})).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith("Error keeping the dagboard's picture", new Error('the store is closed'));
    error.mockRestore();
  });

  it("leaves the save as it was: its options go with it, and it answers the version saved, with a picture or none", async () => {
    const { backend, put } = fakeBackend([BRICK, CHART]);
    put.mockResolvedValue({ version: 'v2' });
    await expect(backend.dagboardRepository.put(REF, DAGBOARD, {}, { disallowOverwrite: true })).resolves.toEqual({ version: 'v2' });
    expect(put).toHaveBeenCalledWith(REF, DAGBOARD, {}, { disallowOverwrite: true });

    await backend.dagCompute.compute({ dag: COMPUTED });
    await expect(backend.dagboardRepository.put(REF, DAGBOARD, {})).resolves.toEqual({ version: 'v2' });
  });

  it('is left to a backend without snapshots', () => {
    const backend = { dagCompute: {}, dagboardRepository: {} } as unknown as Backend;
    expect(withPreviews(backend)).toBe(backend);
  });
});
