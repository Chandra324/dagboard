// Records a sample's snapshot on a monoserver: the results of the app's first compute
// of its dagboard, asked for as ui-core's first run asks (computeDag.ts), with the DAG and the
// dagboard's defaultValues as output fixtures. The run's computation ids and its bricks' logs,
// which differ on every run, are left out, so the same bricks give the same bytes. So are the
// bricks' nodes: the page shows its widgets' results while its first compute runs, and a brick's
// inputs and outputs, its parents' results again, made most of a snapshot's bytes.

import { fromJson, toJson, type JsonValue } from '@bufbuild/protobuf';
import type { Client } from '@microquant/contracts/rpc';
import { BadNodesSchema, DagResultsSchema } from '@microquant/contracts/shared/dag';
import { DagboardSchema, type Dagboard } from '@microquant/contracts/shared/dagboard';
import { canonicalJson } from '@microquant/monoserver/bundles';

/**
 * What would keep the dagboard from loading or computing as a sample, one line each: the
 * monoserver's DAG validation, a panel's widget with no widget node, an input widget, or a
 * visualization whose selection feeds another node, with no default values, and default values
 * for a node that is neither. A visualization's are its selections before the viewer selects
 * anything, such as None, so the bricks a selection drives fall back on their defaults.
 */
export async function problems(client: Client, json: JsonValue): Promise<string[]> {
  const dagboard = fromJson(DagboardSchema, json);
  const found: string[] = [];
  const bad = fromJson(BadNodesSchema, (await client.unary('mq.dag.DagService/Validate', toJson(DagboardSchema, dagboard).dag ?? {})) as JsonValue, {
    ignoreUnknownFields: true,
  });
  for (const [id, error] of Object.entries(bad.items)) {
    found.push(`node ${id}: ${error.code} ${error.message}`);
  }
  const nodes = dagboard.dag?.nodes ?? {};
  const inputs = inputWidgets(dagboard);
  const visualizations = visualizationWidgets(dagboard);
  for (const id of [...inputs, ...visualizations]) {
    if (nodes[id]?.union.case !== 'widget') {
      found.push(`widget ${id} has no widget node`);
    }
  }
  // A selection that feeds a brick needs default values, as an input does, such as none until the
  // viewer selects something, or the brick fails for want of its parent's output
  const selections = visualizations.filter((id) => dagboard.dag?.arcs.some(({ source }) => source?.nodeId === id));
  for (const id of [...inputs, ...selections]) {
    if (dagboard.defaultValues[id] === undefined) {
      found.push(`${inputs.includes(id) ? 'input widget' : 'visualization'} ${id} has no default values`);
    }
  }
  for (const id of Object.keys(dagboard.defaultValues).map(Number)) {
    if (!inputs.includes(id) && !selections.includes(id)) {
      found.push(`default values for node ${id}, which isn't an input widget or a visualization whose selection feeds a node`);
    }
  }
  return found;
}

/**
 * The snapshot of the dagboard's first compute, as the bytes of snapshots/<file>.json: a
 * mq.dag.DagResults in protojson, with its widgets' nodes in id order. Throws when the dagboard
 * has problems, or a node fails.
 */
export async function recordSnapshot(client: Client, json: JsonValue): Promise<Uint8Array> {
  const found = await problems(client, json);
  if (found.length > 0) {
    throw new Error(`the dagboard has problems:\n${found.join('\n')}`);
  }
  const dagboard = toJson(DagboardSchema, fromJson(DagboardSchema, json)) as { dag?: JsonValue; defaultValues?: JsonValue };
  const answer = await client.unary('mq.dag.DagService/Compute', { dag: dagboard.dag, outputFixtures: dagboard.defaultValues ?? {} });
  const results = fromJson(DagResultsSchema, answer as JsonValue, { ignoreUnknownFields: true });
  const failed = results.results.filter(({ output }) => output.case === 'error');
  if (failed.length > 0) {
    throw new Error(`nodes failed:\n${failed.map(({ id, output }) => `node ${id}: ${output.case === 'error' ? `${output.value.code} ${output.value.message}` : ''}`).join('\n')}`);
  }
  results.computationUuid = '';
  const nodes = fromJson(DagboardSchema, json).dag?.nodes ?? {};
  results.results = results.results.filter(({ id }) => nodes[id]?.union.case === 'widget');
  for (const node of results.results) {
    node.computationUuid = '';
    node.logs = [];
  }
  results.results.sort((a, b) => a.id - b.id);
  return canonicalJson(toJson(DagResultsSchema, results));
}

const inputWidgets = (dagboard: Dagboard): number[] => [
  ...(dagboard.inputPanel?.inputWidgets ?? []),
  ...dagboard.tabs.flatMap((tab) => [...(tab.inputPanel?.inputWidgets ?? []), ...tab.outputPanels.flatMap((panel) => panel.inputPanel?.inputWidgets ?? [])]),
].map(({ widget }) => widget?.id ?? 0);

const visualizationWidgets = (dagboard: Dagboard): number[] =>
  dagboard.tabs.flatMap((tab) => tab.outputPanels.flatMap((panel) => panel.visualizationWidgets.map(({ widget }) => widget?.id ?? 0)));
