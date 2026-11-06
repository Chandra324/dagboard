// The computation of a dagboard's DAG.

import type { BadNodesJson, ComputeRequestJson, DAGJson, DagResultsJson, StreamedNodeResultsJson } from '@microquant/contracts/shared/dag';

export interface DagCompute {
  /** Computes the DAG and resolves with the results of every node it computed. */
  compute(req: ComputeRequestJson): Promise<DagResultsJson>;
  /**
   * Computes the DAG, yielding the computation's id first and then each node's results as the node
   * finishes. Aborting the signal, or leaving the loop early, cancels the request. An error the
   * backend reports part way through is thrown as its `google.rpc.Status`.
   */
  computeStream(req: ComputeRequestJson, signal?: AbortSignal): AsyncIterable<StreamedNodeResultsJson>;
  /** Checks the DAG without computing it, and resolves with the errors of the nodes that fail. */
  validate(dag: DAGJson): Promise<BadNodesJson>;
}
