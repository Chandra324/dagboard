// FunctionService's list, get and temporary-brick methods over the registry, in the gateway's
// JSON, for the port router, and DescribeCode, which reads code that isn't saved as
// SaveTmpFunction reads a brick's. The org a query names selects nothing, since the
// edition has one workspace. The router serves Compute, ComputeCode and ValidateSyntax on the
// runtime hosts, and the environment and code-suggestion methods are enterprise or the
// assistant's, so they aren't served here.

import { create, type JsonObject } from '@bufbuild/protobuf';
import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  DescribeCodeRequestSchema, FunctionCodeSchema, FunctionInfoSchema, FunctionMetadataSchema, FunctionRequestSchema, FunctionsMetadataSchema,
  type FunctionInfoJson, type FunctionMetadataJson, type FunctionsMetadataJson,
} from '@microquant/contracts/shared/faasd';
import { toGatewayJson } from '../protojson.ts';
import { JsonFields, readMessage, type GatewayMethods } from '../request.ts';
import type { FunctionRegistry } from './registry.ts';

const SERVICE = 'mq.faasd.FunctionService';

export class FunctionRegistryService {
  private readonly registry: FunctionRegistry;

  constructor(registry: FunctionRegistry) {
    this.registry = registry;
  }

  /** The gateway methods served, `<pkg.Service>/<Method>`, each from a request body to its answer. */
  methods(): GatewayMethods {
    return {
      [`${SERVICE}/ListFunctions`]: (body) => this.listFunctions(body),
      [`${SERVICE}/GetFunction`]: (body) => this.getFunction(body),
      [`${SERVICE}/SaveTmpFunction`]: (body) => this.saveTmpFunction(body),
      [`${SERVICE}/DeleteTmpFunction`]: (body) => this.deleteTmpFunction(body),
      [`${SERVICE}/DescribeCode`]: (body) => this.describeCode(body),
    };
  }

  /** Query → FunctionsMetadata. Query is in the enterprise faasd_cluster.proto. */
  async listFunctions(body: unknown): Promise<FunctionsMetadataJson> {
    const query = JsonFields.of(body, 'Query');
    const items = await this.registry.list(query.string('query'), query.bool('query_is_regex'));
    return toGatewayJson(FunctionsMetadataSchema, create(FunctionsMetadataSchema, { items })) as FunctionsMetadataJson;
  }

  /** FunctionRequest → FunctionInfo. */
  async getFunction(body: unknown): Promise<FunctionInfoJson> {
    const { functionId } = readMessage(FunctionRequestSchema, body);
    return toGatewayJson(FunctionInfoSchema, await this.registry.get(functionId)) as FunctionInfoJson;
  }

  /** SaveTmpFunctionRequest, from the enterprise faasd_cluster.proto, → FunctionMetadata. */
  async saveTmpFunction(body: unknown): Promise<FunctionMetadataJson> {
    const req = JsonFields.of(body, 'SaveTmpFunctionRequest');
    const code = readMessage(FunctionCodeSchema, req.value('function_code'));
    const metadata = await this.registry.saveTemporary(code, req.bool('disallow_overwrite'));
    return toGatewayJson(FunctionMetadataSchema, metadata) as FunctionMetadataJson;
  }

  /**
   * DescribeCodeRequest → FunctionMetadata: what SaveTmpFunction would save of the code, read in
   * the runtime it names, and nothing stored. A runtime with no host is INVALID_ARGUMENT.
   */
  async describeCode(body: unknown): Promise<FunctionMetadataJson> {
    const { runtimeEnvId, code } = readMessage(DescribeCodeRequestSchema, body);
    if (runtimeEnvId === undefined) {
      throw new RpcError(Code.INVALID_ARGUMENT, 'describing code needs its runtime_env_id');
    }
    return toGatewayJson(FunctionMetadataSchema, await this.registry.readMetadata(runtimeEnvId, code)) as FunctionMetadataJson;
  }

  /** FunctionRequest → google.protobuf.Empty. */
  async deleteTmpFunction(body: unknown): Promise<JsonObject> {
    await this.registry.deleteTemporary(readMessage(FunctionRequestSchema, body).functionId);
    return {};
  }
}
