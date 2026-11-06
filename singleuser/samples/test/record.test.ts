// What problems() finds in a dagboard's default values, on a client whose DAG validation finds
// nothing: an input's, and a selection's that feeds a brick, are needed, and any other's
// refused. And what recordSnapshot() keeps of a compute: its widgets' nodes.

import type { JsonValue } from '@bufbuild/protobuf';
import type { Client } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/index.ts';
import { readDagboard } from '../src/pack.ts';
import { problems, recordSnapshot } from '../src/record.ts';

const client = { unary: async () => ({}) } as unknown as Client;

type Dagboard = { defaultValues: Record<string, unknown> };

// Portfolio and PnL, whose Drill Down Table, node 7, sends its selection to positions.from_selection
const portfolio = (): Dagboard & JsonValue =>
  readDagboard(SAMPLES.find((sample) => sample.file === 'portfolio-and-pnl')!) as unknown as Dagboard & JsonValue;

describe("a sample's default values", () => {
  it("are an input's, and a selection's that feeds a brick", async () => {
    expect(await problems(client, portfolio())).toEqual([]);
  });

  it('are needed for a selection that feeds a brick', async () => {
    const dagboard = portfolio();
    delete dagboard.defaultValues['7'];
    expect(await problems(client, dagboard)).toEqual(['visualization 7 has no default values']);
  });

  it("are refused for a visualization whose selection feeds nothing", async () => {
    const dagboard = portfolio();
    // The sunburst, which sends no selection
    dagboard.defaultValues['6'] = { items: [] };
    expect(await problems(client, dagboard)).toEqual([
      "default values for node 6, which isn't an input widget or a visualization whose selection feeds a node",
    ]);
  });
});

describe("a sample's snapshot", () => {
  const dagboard = portfolio() as Dagboard & JsonValue & { dag: { nodes: Record<string, object> } };
  const ids = Object.keys(dagboard.dag.nodes).map(Number);
  const isWidget = (id: number) => 'widget' in dagboard.dag.nodes[id]!;
  // A compute's answer, its nodes in reverse order, each with its inputs, results and logs
  const answer = (failing?: number) => ({
    computationUuid: 'run',
    results: [...ids].reverse().map((id) => ({
      id,
      inputs: { items: [{ name: 'in', value: { scalar: { int: String(id) } } }] },
      ...(id === failing ? { error: { code: 'INTERNAL', message: 'it failed' } } : { results: { items: [] } }),
      computationUuid: 'run',
      logs: [{ message: 'computed' }],
    })),
  });
  const computing = (failing?: number) =>
    ({ unary: async (method: string) => (method.endsWith('/Compute') ? answer(failing) : {}) }) as unknown as Client;

  it("keeps its widgets' nodes, with their inputs, in id order, and leaves out its bricks' and the run's ids and logs", async () => {
    const recorded = JSON.parse(new TextDecoder().decode(await recordSnapshot(computing(), dagboard))) as {
      computationUuid?: string;
      results: { id: number; inputs?: unknown; computationUuid?: string; logs?: unknown }[];
    };
    const widgets = ids.filter(isWidget).sort((a, b) => a - b);
    expect(widgets.length).toBeLessThan(ids.length);
    expect(recorded.computationUuid).toBeUndefined();
    expect(recorded.results.map(({ id }) => id)).toEqual(widgets);
    for (const node of recorded.results) {
      expect(node.inputs).toBeDefined();
      expect(node.computationUuid).toBeUndefined();
      expect(node.logs).toBeUndefined();
    }
  });

  it('fails when a brick fails, though it leaves out its node', async () => {
    const brick = ids.find((id) => !isWidget(id))!;
    await expect(recordSnapshot(computing(brick), dagboard)).rejects.toThrow(`node ${brick}: INTERNAL it failed`);
  });
});
