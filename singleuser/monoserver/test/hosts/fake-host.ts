// A RuntimeHost that runs fake bricks in process: library bricks by `<package>.<module.path>`,
// temporary ones by their code, with the metadata and the syntax check a test gives. It keeps every
// request it gets, with the data files a brick's call brings, and fails as faasd-worker does. Also
// library bricks for the registry.

import { create, type MessageInitShape } from '@bufbuild/protobuf';
import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  FunctionInfoSchema, FunctionResponseSchema, type ComputeTmpFnRequest, type ComputeWorkerRequest, type ExtractTmpFnMetadataRequest,
  type FunctionMetadata, type FunctionResponse,
} from '@microquant/contracts/shared/faasd';
import { RuntimeEnvironmentIdSchema, type RuntimeEnvironmentIdJson } from '@microquant/contracts/shared/runtime';
import type { ValueMap } from '@microquant/contracts/shared/wire_types';
import type { BrickFile, RuntimeHost } from '../../src/hosts/index.ts';
import type { LibraryBrick } from '../../src/registry/index.ts';

/** Pyodide's Python, `_root.lib/pyodide`. */
export const PYODIDE = { org: '_root', bucket: 'lib', name: 'pyodide' } satisfies RuntimeEnvironmentIdJson;

/** A library brick, `_root.lib/<library>/<path>` in the package of the same name, with its metadata in `runtime`. */
export function libraryBrick(
  library: string, path: string, metadata: FunctionMetadata, runtime: RuntimeEnvironmentIdJson = PYODIDE, code = `# ${path}\n`,
): LibraryBrick {
  return {
    library, package: library, path,
    info: create(FunctionInfoSchema, { metadata: { ...metadata, runtimeEnvId: create(RuntimeEnvironmentIdSchema, runtime) }, code }),
  };
}

/** What a fake brick answers, its outputs or error and its logs. A throw is a failed call. */
export type FakeRun = (inputs: ValueMap | undefined, signal: AbortSignal) =>
  MessageInitShape<typeof FunctionResponseSchema> | Promise<MessageInitShape<typeof FunctionResponseSchema>>;

export interface FakeHostOptions {
  /** The library bricks, by `<package>.<module.path>`. */
  library?: Record<string, FakeRun>;
  /** The temporary bricks, by their code. */
  code?: Record<string, FakeRun>;
  /** Reads a temporary brick's metadata from its code. Default: every code fails. */
  metadata?: (code: string) => FunctionMetadata;
  /** Throws for code that doesn't compile. Default: all code compiles. */
  syntax?: (code: string) => void;
  /** Default: 1. */
  workerLimit?: number;
}

export type FakeHostRequest =
  | { method: 'compute'; request: ComputeWorkerRequest; files: readonly BrickFile[] }
  | { method: 'computeTmpFn'; request: ComputeTmpFnRequest; files: readonly BrickFile[] }
  | { method: 'extractTmpFnMetadata' | 'validateSyntax'; request: ExtractTmpFnMetadataRequest };

export class FakeHost implements RuntimeHost {
  readonly workerLimit: number;
  /** Each request, in order. */
  readonly requests: FakeHostRequest[] = [];
  /** The signal of each call that runs a brick, in order. */
  readonly signals: AbortSignal[] = [];
  /** The library of each prefetch, in order: undefined for the host's own. */
  readonly prefetched: (string | undefined)[] = [];
  private readonly options: FakeHostOptions;

  constructor(options: FakeHostOptions = {}) {
    this.options = options;
    this.workerLimit = options.workerLimit ?? 1;
  }

  async compute(request: ComputeWorkerRequest, signal: AbortSignal, files: readonly BrickFile[] = []): Promise<FunctionResponse> {
    this.requests.push({ method: 'compute', request, files });
    const functionId = request.request?.functionId ?? '';
    const run = this.options.library?.[functionId];
    if (run === undefined) {
      throw new RpcError(Code.NOT_FOUND, `Function ${functionId} not found`);
    }
    return this.run(functionId, run, request.request?.inputs, signal);
  }

  async computeTmpFn(request: ComputeTmpFnRequest, signal: AbortSignal, files: readonly BrickFile[] = []): Promise<FunctionResponse> {
    this.requests.push({ method: 'computeTmpFn', request, files });
    const run = this.options.code?.[request.code];
    if (run === undefined) {
      throw new RpcError(Code.INTERNAL, `no fake brick has the code of ${request.functionName}`);
    }
    return this.run(request.functionName, run, request.inputs, signal);
  }

  async extractTmpFnMetadata(request: ExtractTmpFnMetadataRequest): Promise<FunctionMetadata> {
    this.requests.push({ method: 'extractTmpFnMetadata', request });
    if (this.options.metadata === undefined) {
      throw new RpcError(Code.INTERNAL, 'the fake host reads no metadata');
    }
    return this.options.metadata(request.code);
  }

  async validateSyntax(request: ExtractTmpFnMetadataRequest): Promise<void> {
    this.requests.push({ method: 'validateSyntax', request });
    this.options.syntax?.(request.code);
  }

  prefetch(library?: string): void {
    this.prefetched.push(library);
  }

  private async run(functionId: string, run: FakeRun, inputs: ValueMap | undefined, signal: AbortSignal): Promise<FunctionResponse> {
    this.signals.push(signal);
    signal.throwIfAborted();
    return create(FunctionResponseSchema, { functionId, ...(await run(inputs, signal)) });
  }
}

/** A run that never ends by itself: it rejects with the signal's reason when the call is cancelled. */
export const hang: FakeRun = (_, signal) => new Promise((_resolve, reject) => {
  signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
});
