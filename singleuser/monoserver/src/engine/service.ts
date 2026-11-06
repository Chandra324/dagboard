// DagService's methods on the engine, as dagger's handler/handler.go serves them.

import { create } from '@bufbuild/protobuf';
import {
  BadNodesSchema, DagResultsSchema, StreamedNodeResultsSchema, type BadNodes, type ComputeRequest, type Cycles, type DAG,
  type DagResults, type NodeResults, type StreamedNodeResults,
} from '@microquant/contracts/shared/dag';
import { Engine, findCycles, type EngineOptions } from './engine.ts';

export class DagService {
  private readonly engine: Engine;

  constructor(options: EngineOptions) {
    this.engine = new Engine(options);
  }

  findCycles(dag: DAG): Cycles {
    return findCycles(dag);
  }

  validate(dag: DAG): BadNodes {
    return create(BadNodesSchema, { items: Object.fromEntries(this.engine.validate(dag)) });
  }

  async compute(req: ComputeRequest, signal?: AbortSignal): Promise<DagResults> {
    const results: NodeResults[] = [];
    for await (const nr of this.results(req, signal)) {
      results.push(nr);
    }
    return create(DagResultsSchema, { results, computationUuid: crypto.randomUUID() });
  }

  // The computation uuid first, then each node's results as soon as the node finishes.
  async *computeAsync(req: ComputeRequest, signal?: AbortSignal): AsyncGenerator<StreamedNodeResults> {
    yield create(StreamedNodeResultsSchema, { uuidOrResults: { case: 'computationUuid', value: crypto.randomUUID() } });
    for await (const nr of this.results(req, signal)) {
      yield create(StreamedNodeResultsSchema, { uuidOrResults: { case: 'results', value: nr } });
    }
  }

  // With output nodes, only their results and every error are returned.
  private async *results(req: ComputeRequest, signal?: AbortSignal): AsyncGenerator<NodeResults> {
    const outputNodes = new Set(req.outputNodes);
    for await (const nr of this.engine.compute(req, signal)) {
      if (outputNodes.size === 0 || nr.output.case === 'error' || outputNodes.has(nr.id)) {
        yield nr;
      }
    }
  }
}
