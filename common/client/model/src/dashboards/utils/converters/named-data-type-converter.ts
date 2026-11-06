import type { NamedDataTypeJson } from '@microquant/contracts/shared/faasd';

import type { NamedVariable } from '../../types/LatestWidgetConfig.ts';
import { fromDataType } from './data-type-converter.ts';

export function fromNamedDataType(object: NamedDataTypeJson): NamedVariable {
  return {
    name: object.name || '',
    ...fromDataType(object.dataType!),
  } as NamedVariable;
}
