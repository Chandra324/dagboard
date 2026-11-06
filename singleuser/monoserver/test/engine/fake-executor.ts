// A FunctionExecutor that runs fake bricks in process, like dagger's fakeExecutor
// (dagengine/engine_test.go), and the fake bricks of the engine vectors.

import { create, fromJson, type JsonValue, type MessageInitShape } from '@bufbuild/protobuf';
import type { FakeBrick } from '@microquant/conformance';
import {
  FunctionMetadataSchema, FunctionResponseSchema, LogEntrySchema, type FunctionMetadata, type FunctionResponse,
} from '@microquant/contracts/shared/faasd';
import { ErrorSchema, ValueMapSchema, type ValueMap } from '@microquant/contracts/shared/wire_types';
import type { FunctionExecutor } from '../../src/engine/index.ts';

export interface FakeFunction {
  // Without metadata, the brick has none: asking for it throws, as faasd's NotFound does.
  metadata?: FunctionMetadata;
  // What the brick answers, its outputs or error and its logs. Without it, the brick
  // returns no outputs. A throw is a failed call.
  run?: (inputs: ValueMap | undefined) => MessageInitShape<typeof FunctionResponseSchema>;
}

export class FakeExecutor implements FunctionExecutor {
  private readonly functions: Record<string, FakeFunction>;
  // Each compute call, in order
  readonly calls: { functionId: string; inputs: ValueMap | undefined }[] = [];
  running = 0;
  maxRunning = 0;
  // How long each compute call takes, in milliseconds
  delay = 0;

  constructor(functions: Record<string, FakeFunction> = {}) {
    this.functions = functions;
  }

  async metadata(functionId: string): Promise<FunctionMetadata | undefined> {
    const metadata = this.functions[functionId]?.metadata;
    if (metadata === undefined) {
      throw new Error(`no such function: ${functionId}`);
    }
    return metadata;
  }

  async compute(functionId: string, inputs: ValueMap | undefined): Promise<FunctionResponse> {
    this.calls.push({ functionId, inputs });
    this.maxRunning = Math.max(this.maxRunning, ++this.running);
    try {
      if (this.delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.delay));
      }
      const fn = this.functions[functionId];
      if (fn === undefined) {
        throw new Error(`no such function: ${functionId}`);
      }
      return create(FunctionResponseSchema, { functionId, ...fn.run?.(inputs) });
    } finally {
      this.running--;
    }
  }

  // The inputs of each call of a brick
  inputs(functionId: string): (ValueMap | undefined)[] {
    return this.calls.filter((c) => c.functionId === functionId).map((c) => c.inputs);
  }
}

// A fake brick of the engine vectors (@microquant/conformance), as the multi-user edition's
// conformance runs serve it to dagger
export function vectorFunction({ metadata, result }: FakeBrick): FakeFunction {
  return {
    metadata: metadata === undefined ? undefined : fromJson(FunctionMetadataSchema, metadata as JsonValue),
    run: (inputs) => {
      if (result?.rpcError !== undefined) {
        throw new Error(result.rpcError);
      }
      const logs = (result?.logs ?? []).map((entry) => fromJson(LogEntrySchema, entry as JsonValue));
      if (result?.error !== undefined) {
        return { union: { case: 'error', value: fromJson(ErrorSchema, result.error as JsonValue) }, logs };
      }
      if (result?.echo) {
        return { union: { case: 'outputs', value: inputs ?? create(ValueMapSchema) }, logs };
      }
      if (result?.outputs !== undefined) {
        return { union: { case: 'outputs', value: fromJson(ValueMapSchema, result.outputs as JsonValue) }, logs };
      }
      return { logs };
    },
  };
}
