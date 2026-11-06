import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';

import type { FunctionNode } from '../../../dashboards/types/DashboardWrapper.ts';
import { fromNamedDataType } from '../../../dashboards/utils/converters/named-data-type-converter.ts';
import { fromNamedInputSpec } from '../../../dashboards/utils/converters/named-input-spec-converter.ts';

export function fromFunctionMetdata(
  object: FunctionMetadataJson
): FunctionNode {
  const inputs = (object.inputs || []).map(fromNamedInputSpec);
  const outputs = (object.outputs || []).map(fromNamedDataType);
  // The settings are specifically for DAGs, which are not relevant (for now) to FunctionMetadata
  return {
    inputs,
    outputs,
    type: 'function',
    doc: object.doc,
    settings: [],
    functionId: '',
  };
}
