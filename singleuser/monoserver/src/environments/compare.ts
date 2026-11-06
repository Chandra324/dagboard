// A dagboard's results recomputed on another release of the managed Python environment, beside its
// saved results: node by node, each output as canonical JSON, so the same values in the same
// order are the same, and any other value, a missing node, or an error where there was none, differs.

import { toJson, type JsonValue } from '@bufbuild/protobuf';
import { NodeResultsSchema, type DAG, type DagResults, type NodeResults } from '@microquant/contracts/shared/dag';
import { sameBytes } from '../bytes.ts';
import { canonicalJson } from '../bundles/files.ts';

/** What differs between a dagboard's saved results and its new ones. */
interface ResultsChange {
  same: boolean;
  /** The bricks of the nodes that differ, by id, each once, in node order: a node that isn't a brick's by `node <id>`. */
  bricks: string[];
}

// A node's output, as JSON: its results, or that it failed, without the error's text, which may name a line
function output(node: NodeResults | undefined): Uint8Array {
  if (node === undefined) {
    return canonicalJson({ missing: true });
  }
  const { results = null, error } = toJson(NodeResultsSchema, node) as { results?: JsonValue; error?: JsonValue };
  return canonicalJson(error !== undefined ? { failed: true } : { results });
}

/** How `now`, a dagboard's results recomputed, differs from `saved`, node by node, naming each node by its brick in `dag`. */
export function compareResults(saved: DagResults, now: DagResults, dag?: DAG): ResultsChange {
  const recomputed = new Map(now.results.map((node) => [node.id, node]));
  const bricks: string[] = [];
  for (const node of [...saved.results].sort((a, b) => a.id - b.id)) {
    if (!sameBytes(output(node), output(recomputed.get(node.id)))) {
      const of = dag?.nodes[node.id]?.union;
      const brick = of?.case === 'function' && of.value.functionId !== '' ? of.value.functionId : `node ${node.id}`;
      if (!bricks.includes(brick)) {
        bricks.push(brick);
      }
    }
  }
  return { same: bricks.length === 0, bricks };
}
