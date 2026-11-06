import type { NamedOutputSpecJson } from '@microquant/contracts/shared/dag';

import type { NamedVariable } from '../../types/LatestWidgetConfig.ts';
import { fromDataType, toDataType } from './data-type-converter.ts';

export function toNamedOutputSpec(
  namedVariable: NamedVariable
): NamedOutputSpecJson {
  const { name } = namedVariable;
  return { name, spec: { dataType: toDataType(namedVariable) } };
}

export function fromNamedOutputSpec(
  namedSpec: NamedOutputSpecJson
): NamedVariable {
  return {
    name: namedSpec.name!,
    ...fromDataType(namedSpec.spec!.dataType!),
  } as NamedVariable;
}
