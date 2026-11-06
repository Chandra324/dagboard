import type { DataTypeJson } from '@microquant/contracts/shared/type_system';
import type { NamedValueJson } from '@microquant/contracts/shared/wire_types';

import type { NamedVariable } from '../../types/LatestWidgetConfig.ts';
import {
  fromWireTypesValue,
  toWireTypesValue,
} from '../../../core/utils/converters/wire-types-value-converter.ts';

export function toWireTypesNamedValue(value: NamedVariable): NamedValueJson {
  return { name: value.name, value: toWireTypesValue(value) };
}

export function fromWireTypesNamedValue(
  item: NamedValueJson,
  dataType: DataTypeJson
): NamedVariable {
  return {
    name: item.name!,
    ...fromWireTypesValue(item.value!, dataType),
  } as NamedVariable;
}
