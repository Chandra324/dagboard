// The monoserver's conformance target (@microquant/conformance): it calls the port router over a
// MessageChannel, as backend-worker does, in the API gateway's JSON. Fixtures of methods the
// router doesn't serve yet are skipped, with the reason. Also fakes of the four bricks mq-init's
// DagService fixtures use, whose multi-user ids the registry doesn't have.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { create, toJson, type JsonValue } from '@bufbuild/protobuf';
import { DEFAULT_FIXTURES, TargetFailure, type Reply, type Target } from '@microquant/conformance';
import { Client, RpcError, serve } from '@microquant/contracts/rpc';
import { FunctionMetadataSchema, FunctionResponseSchema, type FunctionMetadata, type FunctionResponse } from '@microquant/contracts/shared/faasd';
import { ValueMapSchema, type SeriesJson, type ValueJson, type ValueMap, type ValueMapJson } from '@microquant/contracts/shared/wire_types';
import type { FunctionExecutor } from '../src/engine/index.ts';
import { fromGatewayJson } from '../src/protojson.ts';
import type { Router } from '../src/router.ts';
import { brickMeta, t } from './engine/builders.ts';

export class MonoserverTarget implements Target {
  readonly name = 'monoserver over postMessage';
  readonly skipsEnterpriseOnly = true;
  // Replaceable between calls, as the engine vectors replace it
  protected router: Router;
  private readonly channel = new MessageChannel();
  private readonly client: Client;
  private readonly stop: () => void;

  constructor(router: Router) {
    this.router = router;
    this.stop = serve(this.channel.port2, {
      unary: (method, body, context) => this.router.unary(method, body, context),
      stream: (method, body, context) => this.router.stream(method, body, context),
    });
    this.client = new Client(this.channel.port1);
  }

  skipReason(method: string): string | undefined {
    return this.router.methods.includes(method) ? undefined : `the monoserver doesn't serve ${method} yet`;
  }

  async call(method: string, body: unknown): Promise<Reply> {
    try {
      return { ok: true, response: await this.client.unary(method, body) };
    } catch (err) {
      if (err instanceof RpcError) {
        return { ok: false, error: err.status };
      }
      throw new TargetFailure(err instanceof Error ? err.message : String(err));
    }
  }

  close(): void {
    this.client.close();
    this.stop();
    this.channel.port1.close();
    this.channel.port2.close();
  }
}

const fixture = (file: string): unknown => JSON.parse(readFileSync(join(DEFAULT_FIXTURES, file), 'utf8'));

// The metadata faasd returns for a brick, from the fixture that recorded it
const metadataFrom = (file: string): FunctionMetadata =>
  fromGatewayJson(FunctionMetadataSchema, (fixture(file) as { metadata: JsonValue }).metadata);

type Inputs = Record<string, ValueJson>;

// Fakes of the bricks in fixtures 44 and 64-66, which compute in protojson
export class MqInitExecutor implements FunctionExecutor {
  private readonly bricks: Record<string, { metadata: FunctionMetadata; run: (inputs: Inputs) => ValueJson }> = {
    'test.shared/brickutils/series.multiply': {
      metadata: brickMeta({ s: t.series, multiplier: t.float }, { '': t.series }),
      run: ({ s, multiplier }) => ({
        series: { ...s.series, values: { floats: { items: (s.series!.values!.floats!.items ?? []).map((x) => Number(x) * Number(multiplier.scalar!.float)) } } },
      }),
    },
    'test.shared/brickutils/cast.series_to_df': {
      metadata: brickMeta({ series: t.series, levels: { type: { series: { values: 'INT', container: 'LIST' } }, default: { none: {} } } }, { '': { dataframe: {} } }),
      run: ({ series }) => unstack(series.series!),
    },
    '_private/myfunc': {
      metadata: metadataFrom('60.resp.json'),
      run: ({ value }) => ({ scalar: { float: Number(value.scalar!.float) * 13 } }),
    },
    'test.shared/examples/math.sqrt': {
      metadata: metadataFrom('61.resp.json'),
      run: ({ x }) => ({ scalar: { float: Number(x.scalar!.float) ** 0.5 } }),
    },
  };

  async metadata(functionId: string): Promise<FunctionMetadata | undefined> {
    return this.bricks[functionId]?.metadata;
  }

  async compute(functionId: string, inputs: ValueMap | undefined): Promise<FunctionResponse> {
    const json = inputs === undefined ? {} : toJson(ValueMapSchema, inputs) as ValueMapJson;
    const values = Object.fromEntries((json.items ?? []).map((i) => [i.name ?? '', i.value ?? {}]));
    const outputs = fromGatewayJson(ValueMapSchema, { items: [{ name: '', value: this.bricks[functionId].run(values) }] });
    return create(FunctionResponseSchema, { functionId, union: { case: 'outputs', value: outputs } });
  }
}

// series.unstack() for a two-level index with every pair present
function unstack(s: SeriesJson): ValueJson {
  const [rows, cols] = s.index!.dimensions!;
  const values = s.values!.floats!.items ?? [];
  const nCols = cols.size!;
  return {
    dataframe: {
      rowsIndex: { dimensions: [rows] },
      colsIndex: { dimensions: [cols] },
      arrays: Array.from({ length: nCols }, (_, j) => ({ floats: { items: values.filter((_, k) => k % nCols === j) } })),
    },
  };
}
