// The DAG engine, from dagger's Engine (dagengine/engine.go and compute.go). Results are
// yielded as each node finishes.

import { create } from '@bufbuild/protobuf';
import {
  CyclesSchema, InputSpecSchema, NodeResultsSchema, type ComputeRequest, type Cycles, type DAG, type FunctionNode, type InputSpec,
  type NodeLogEntry, type NodeResults, type Vertex,
} from '@microquant/contracts/shared/dag';
import type { FunctionMetadata, FunctionResponse } from '@microquant/contracts/shared/faasd';
import { ValueMapSchema, type Error as WireError, type ValueMap } from '@microquant/contracts/shared/wire_types';
import { NodeErr } from './errors.ts';
import { functionResults, type FunctionResults } from './functions.ts';
import { adjacencyStructure, findAncestors, findCycles as cyclesOf, findDescendants, intArcs, type AdjacencyList, type AdjacencyStructure } from './graph.ts';
import { nodeInputs, type IncomingArcs } from './inputs.ts';
import { toSlots, toValueMap, type Slots } from './slots.ts';
import { compatibleValueDataType } from './typecheck.ts';
import { hasNodes, nodeIds, nodeOf, nodeSpecs, validateDag, type BadNodeMap } from './validate.ts';

// Runs bricks, whatever their language: in the single-user edition, the Pyodide pool. A brick
// is known by its function id, and takes and returns wire_types values.
export interface FunctionExecutor {
  // The brick's metadata, or undefined when it has none. A throw counts as none.
  metadata(functionId: string, signal: AbortSignal): Promise<FunctionMetadata | undefined>;
  // Runs a brick. A throw becomes a COMPUTATION_ERROR with the thrown message. The signal aborts
  // when the computation ends or the node's timeout passes. An executor whose bricks can wait for a
  // worker, as for a seat another tab holds, calls `waiting(true)` as a brick starts to wait
  // and `waiting(false)` once it has one: the timeout stops meanwhile, and then starts again, so a
  // brick doesn't time out before it runs.
  compute(functionId: string, inputs: ValueMap | undefined, signal: AbortSignal, waiting?: (waits: boolean) => void): Promise<FunctionResponse>;
  // Starts fetching ahead what the bricks will import, as a computation starts. Never throws.
  prefetch?(functionIds: readonly string[]): void;
}

export interface EngineOptions {
  executor: FunctionExecutor;
  // Lets unknown and cross-kind slot types through, as dagger does by default.
  optimistic?: boolean;
  // How many nodes run at once. With 1, the default, nodes start in ascending id order and
  // the results come in the same order on every run: the deterministic order for tests.
  parallelization?: number;
}

/**
 * How long a brick may run when its node sets no timeout: 150 s, multi-user's cap, which is the
 * API gateway's per call.
 */
export const DEFAULT_TIMEOUT_MILLISECONDS = 150_000;

export const READY = 0;
const PROCESSING = 1;
export const SUCCESS = 2;
export const FAILED = 3;
export type NodeStatus = typeof READY | typeof PROCESSING | typeof SUCCESS | typeof FAILED;

// The candidates, all nodes when there are none, that are READY and whose parents have
// all succeeded. A node missing from the map is outside the scope, so it never runs.
export function findUnblockedNodes(status: Map<number, NodeStatus>, candidates: number[], parents: AdjacencyList): number[] {
  return (candidates.length === 0 ? [...status.keys()] : candidates)
    .filter((nid) => status.get(nid) === READY && (parents.get(nid) ?? []).every((p) => status.get(p) === SUCCESS))
    .sort((a, b) => a - b);
}

// Results always have a value map, empty when the node has none, as dagger's do once encoded.
function nodeResults(id: number, results: ValueMap | undefined, inputs: ValueMap | undefined, logs: NodeLogEntry[] = []): NodeResults {
  return create(NodeResultsSchema, { id, inputs, output: { case: 'results', value: results ?? create(ValueMapSchema) }, logs });
}

function errorResults(id: number, error: WireError, logs: NodeLogEntry[] = []): NodeResults {
  return create(NodeResultsSchema, { id, output: { case: 'error', value: error }, logs });
}

export class Engine {
  private readonly executor: FunctionExecutor;
  private readonly optimistic: boolean;
  private readonly parallelization: number;

  constructor(options: EngineOptions) {
    this.executor = options.executor;
    this.optimistic = options.optimistic ?? true;
    this.parallelization = Math.max(options.parallelization ?? 1, 1);
  }

  // The DAG's bad nodes, with an error for each
  validate(dag: DAG): BadNodeMap {
    return validateDag(dag, this.optimistic);
  }

  // Computes the request's DAG, and yields each node's results as the node finishes. Errors
  // are also yielded for node ids the DAG lacks, so there can be more results than nodes.
  // Aborting the signal, or leaving the iteration early, stops scheduling and aborts the
  // signal the running bricks got; an abort rejects the iteration with the signal's reason.
  compute(req: ComputeRequest, signal?: AbortSignal): AsyncGenerator<NodeResults> {
    return new Computation(this.executor, this.optimistic, this.parallelization).run(req, signal);
  }
}

// The DAG's cycles
export function findCycles(dag: DAG): Cycles {
  return create(CyclesSchema, { items: cyclesOf(intArcs(dag.arcs)).map((items) => ({ items })) });
}

class Computation {
  private readonly executor: FunctionExecutor;
  private readonly optimistic: boolean;
  private readonly parallelization: number;
  // Aborted when the computation ends, however it ends, so no brick outlives it
  private readonly controller = new AbortController();
  private readonly status = new Map<number, NodeStatus>();
  // Output fixtures, then the results of computed nodes.
  private readonly results = new Map<number, Slots | undefined>();
  private readonly incoming: IncomingArcs = new Map();
  private dag: DAG | undefined;
  private graph: AdjacencyStructure = { children: new Map(), parents: new Map(), islands: new Set() };

  constructor(executor: FunctionExecutor, optimistic: boolean, parallelization: number) {
    this.executor = executor;
    this.optimistic = optimistic;
    this.parallelization = parallelization;
  }

  async *run(req: ComputeRequest, signal?: AbortSignal): AsyncGenerator<NodeResults> {
    const abort = (): void => this.controller.abort(signal?.reason);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      signal?.throwIfAborted();
      yield* this.computeDag(req);
    } finally {
      signal?.removeEventListener('abort', abort);
      this.controller.abort();
    }
  }

  private get signal(): AbortSignal {
    return this.controller.signal;
  }

  private async *computeDag(req: ComputeRequest): AsyncGenerator<NodeResults> {
    if (!hasNodes(req.dag)) {
      return;
    }
    const dag = req.dag;
    this.dag = dag;
    const bad = validateDag(dag, this.optimistic);
    const nodes = nodeIds(dag);
    this.graph = adjacencyStructure(intArcs(dag.arcs), nodes);
    // An arc without a target reads as node 0, slot "".
    for (const arc of dag.arcs) {
      const target = arc.target?.nodeId ?? 0;
      const slots = this.incoming.get(target) ?? new Map<string, Vertex | undefined>();
      this.incoming.set(target, slots.set(arc.target?.slotKey ?? '', arc.source));
    }

    // Scope: the output nodes, all nodes by default, and their ancestors. Only they are in the
    // status map, and nodes outside it never run.
    let outputNodes = req.outputNodes;
    if (outputNodes.length === 0) {
      outputNodes = nodes;
    } else {
      for (const nid of outputNodes.filter((n) => nodeOf(dag, n) === undefined)) {
        bad.set(nid, new NodeErr('MISSING_NODE', 'Missing output node').wire);
      }
    }
    for (const nid of [...findAncestors(this.graph.parents, outputNodes), ...outputNodes]) {
      this.status.set(nid, READY);
    }

    // What the bricks in scope import, fetched while the first ones run
    this.executor.prefetch?.([...new Set([...this.status.keys()].flatMap((nid) => {
      const union = nodeOf(dag, nid)?.union;
      return union?.case === 'function' ? [union.value.functionId] : [];
    }))]);

    for (const [nid, err] of this.processOutputFixtures(dag, req.outputFixtures)) {
      if (!bad.has(nid)) {
        bad.set(nid, err);
      }
    }
    for (const [nid, err] of bad) {
      yield errorResults(nid, err);
    }
    yield* this.failNodes([...bad.keys()]);
    yield* this.skipIslands(dag);
    yield* this.schedule();
  }

  // Output fixtures, keyed by node id or, under node id -1, by output slot alias.
  private processOutputFixtures(dag: DAG, fixtures: ComputeRequest['outputFixtures']): BadNodeMap {
    const bad: BadNodeMap = new Map();
    const fixtureError = (message: string): NodeErr => new NodeErr('INCOMPATIBLE_FIXTURE', message);
    // Node ids come in ascending order and -1 comes last, so aliases add to a node's own
    // fixtures; Go's map order sometimes drops them instead.
    for (const [key, vm] of Object.entries(fixtures)) {
      const nid = Number(key);
      // A fixture with no items has no slots
      const fixture = toSlots(vm) ?? new Map();
      if (nid === -1) {
        for (const [alias, value] of fixture) {
          const vertex = dag.outputSlotAliases[alias];
          if (vertex === undefined) {
            continue;
          }
          const target = vertex.nodeId;
          const slot = vertex.slotKey;
          const node = nodeOf(dag, target);
          if (node === undefined) {
            bad.set(target, fixtureError('missing target node for alias').withJsonDetails('alias', alias).wire);
            continue;
          }
          const outSpecs = nodeSpecs(node)[1];
          if (outSpecs.has(slot) && compatibleValueDataType(value, outSpecs.get(slot)?.dataType, this.optimistic)) {
            const slots = this.results.get(target) ?? new Map();
            this.results.set(target, slots.set(slot, value));
          } else {
            bad.set(target, fixtureError('output fixture type is incompatible').withJsonDetails('alias', alias).withJsonDetails('slot', slot).wire);
          }
        }
        continue;
      }
      const node = nodeOf(dag, nid);
      if (node === undefined) {
        continue;
      }
      const outSpecs = nodeSpecs(node)[1];
      const slots: Slots = new Map();
      for (const [slot, value] of fixture) {
        if (outSpecs.has(slot) && compatibleValueDataType(value, outSpecs.get(slot)?.dataType, this.optimistic)) {
          slots.set(slot, value);
        } else {
          bad.set(nid, fixtureError('Incompatible output fixture for node').withJsonDetails('slot', slot).wire);
        }
      }
      this.results.set(nid, slots);
    }
    return bad;
  }

  // Fails the given nodes and gives their descendants in the scope a PARENT_ERROR.
  private *failNodes(failed: number[]): Generator<NodeResults> {
    const failedSet = new Set(failed);
    for (const nid of findDescendants(this.graph.children, failed)) {
      if (!failedSet.has(nid) && this.status.get(nid) === READY) {
        yield errorResults(nid, new NodeErr('PARENT_ERROR').wire);
        this.status.set(nid, FAILED);
      }
    }
    for (const nid of failed) {
      this.status.set(nid, FAILED);
    }
  }

  // Nodes in the scope without arcs or input fixtures are not computed: they return their
  // output fixtures, if any, and no inputs.
  private *skipIslands(dag: DAG): Generator<NodeResults> {
    for (const nid of this.graph.islands) {
      const union = nodeOf(dag, nid)?.union;
      const inputs = union?.case === undefined ? [] : union.value.inputs;
      if (this.status.get(nid) !== READY || inputs.some((i) => i.spec?.fixture !== undefined)) {
        continue;
      }
      this.status.set(nid, SUCCESS);
      yield nodeResults(nid, toValueMap(this.results.get(nid)), undefined);
    }
  }

  private async *schedule(): AsyncGenerator<NodeResults> {
    this.signal.throwIfAborted();
    const aborted = new Promise<never>((_, reject) => {
      this.signal.addEventListener('abort', () => reject(this.signal.reason), { once: true });
    });
    aborted.catch(() => {});
    const queue: number[] = [];
    const assign = (candidates: number[]): void => {
      for (const nid of findUnblockedNodes(this.status, candidates, this.graph.parents)) {
        this.status.set(nid, PROCESSING);
        queue.push(nid);
      }
    };
    assign([]);
    const running = new Map<number, Promise<NodeResults>>();
    const start = (): void => {
      while (queue.length > 0 && running.size < this.parallelization) {
        const nid = queue.shift()!;
        running.set(nid, this.computeNode(nid));
      }
    };
    start();
    while (running.size > 0) {
      const nr = await Promise.race([...running.values(), aborted]);
      running.delete(nr.id);
      let failed: NodeResults[] = [];
      if (nr.output.case === 'error') {
        failed = [...this.failNodes([nr.id])];
      } else {
        this.results.set(nr.id, toSlots(nr.output.value));
        this.status.set(nr.id, SUCCESS);
        assign(this.graph.children.get(nr.id) ?? []);
      }
      // Start the next nodes before handing over this result, so a slow reader doesn't
      // hold them up.
      start();
      yield nr;
      yield* failed;
    }
  }

  private async computeNode(nid: number): Promise<NodeResults> {
    const union = nodeOf(this.dag!, nid)?.union;
    const specs = new Map<string, InputSpec | undefined>();
    switch (union?.case) {
      case 'function': {
        // A function's slot types and defaults come from its brick, its fixtures from the
        // node. Without metadata the brick runs with no inputs.
        const dagSpecs = new Map(union.value.inputs.map((i) => [i.name, i.spec]));
        for (const i of (await this.metadata(union.value))?.inputs ?? []) {
          specs.set(i.name, create(InputSpecSchema, { dataType: i.spec?.dataType, defaultValue: i.spec?.defaultValue, fixture: dagSpecs.get(i.name)?.fixture }));
        }
        break;
      }
      case 'widget':
      case 'passthrough':
        for (const i of union.value.inputs) {
          specs.set(i.name, i.spec);
        }
        break;
      default:
        return errorResults(nid, new NodeErr('INVALID_DAG_NODE').wire);
    }

    const resolved = nodeInputs(nid, specs, this.incoming, this.results, this.optimistic);
    if ('error' in resolved) {
      return errorResults(nid, resolved.error.wire);
    }
    const inputs = toValueMap(resolved.inputs);
    const fixture = this.results.has(nid) ? toValueMap(this.results.get(nid)) : undefined;
    switch (union.case) {
      case 'function': {
        if (fixture !== undefined) {
          return nodeResults(nid, fixture, inputs);
        }
        const out = await this.computeFunction(union.value, inputs);
        // Error results don't carry the inputs.
        return 'error' in out ? errorResults(nid, out.error, out.logs) : nodeResults(nid, out.outputs, inputs, out.logs);
      }
      case 'widget':
        return nodeResults(nid, fixture, inputs);
      case 'passthrough':
        // A passthrough node returns its fixture or its inputs, and no inputs.
        return nodeResults(nid, fixture ?? inputs, undefined);
    }
  }

  private async metadata(fn: FunctionNode): Promise<FunctionMetadata | undefined> {
    try {
      return await this.executor.metadata(fn.functionId, this.signal);
    } catch {
      return undefined;
    }
  }

  // Runs a brick, until its node's timeout or the end of the computation, whichever comes first.
  // Either aborts the brick's signal, so one signal cancels a brick in every runtime host. The
  // timeout stops while the executor says the brick waits for a worker, as for a seat that other
  // tabs hold, and starts again once it has one.
  private async computeFunction(fn: FunctionNode, inputs: ValueMap | undefined): Promise<FunctionResults> {
    const milliseconds = fn.timeoutMilliseconds > 0 ? fn.timeoutMilliseconds : DEFAULT_TIMEOUT_MILLISECONDS;
    const controller = new AbortController();
    const abort = (): void => controller.abort(this.signal.reason);
    this.signal.addEventListener('abort', abort, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    let arm = (): void => {};
    const timedOut = new Promise<FunctionResults>((resolve) => {
      arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          settled = true;
          const message = `timed out after ${milliseconds} ms`;
          // Settled before the abort, so the brick's own answer to it comes too late
          resolve({ error: new NodeErr('COMPUTATION_ERROR', message).wire, logs: [] });
          controller.abort(new DOMException(message, 'TimeoutError'));
        }, milliseconds);
      };
      arm();
    });
    const waiting = (waits: boolean): void => {
      if (settled) {
        return;
      }
      if (waits) {
        clearTimeout(timer);
      } else {
        arm();
      }
    };
    try {
      return await Promise.race([this.runFunction(fn, inputs, controller.signal, waiting), timedOut]);
    } finally {
      settled = true;
      clearTimeout(timer);
      this.signal.removeEventListener('abort', abort);
    }
  }

  private async runFunction(fn: FunctionNode, inputs: ValueMap | undefined, signal: AbortSignal, waiting: (waits: boolean) => void): Promise<FunctionResults> {
    let resp: FunctionResponse;
    try {
      resp = await this.executor.compute(fn.functionId, inputs, signal, waiting);
    } catch (e) {
      return { error: new NodeErr('COMPUTATION_ERROR', e instanceof Error ? e.message : String(e)).wire, logs: [] };
    }
    return functionResults(resp);
  }
}
