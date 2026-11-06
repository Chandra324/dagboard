import type { NamedInputSpecJson } from '@microquant/contracts/shared/dag';
import type { ValueJson } from '@microquant/contracts/shared/wire_types';

import type { NamedVariable } from '../../types/LatestWidgetConfig.ts';
import {
  fromWireTypesValue,
  toWireTypesValue,
} from '../../../core/utils/converters/wire-types-value-converter.ts';
import { fromDataType, toDataType } from './data-type-converter.ts';

export function toNamedInputSpec(
  namedVariable: NamedVariable
): NamedInputSpecJson {
  const defaultValue =
    namedVariable.defaultValue === undefined
      ? undefined
      : toWireTypesValue({
          ...namedVariable,
          value: namedVariable.defaultValue,
        } as NamedVariable);
  const fixture: ValueJson | undefined =
    namedVariable.fixtureValue === undefined
      ? undefined
      : toWireTypesValue({
          ...namedVariable,
          value: namedVariable.fixtureValue,
        } as NamedVariable);
  const pbDataType = toDataType(namedVariable);

  return {
    name: namedVariable.name,
    spec: { dataType: pbDataType, defaultValue, fixture },
  };
}

export function fromNamedInputSpec(
  namedSpec: NamedInputSpecJson
): NamedVariable {
  const { dataType, defaultValue, fixture } = namedSpec.spec!;
  const _default =
    defaultValue == undefined
      ? undefined
      : fromWireTypesValue(defaultValue, dataType!).value;
  const _fixture =
    fixture == undefined
      ? undefined
      : fromWireTypesValue(fixture, dataType!).value;
  const data = fromDataType(dataType!);

  return {
    ...data,
    name: namedSpec.name!,
    defaultValue: _default,
    fixtureValue: _fixture,
  } as NamedVariable;
}
