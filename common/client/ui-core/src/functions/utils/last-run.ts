import type {
  NamedValueJson,
  ValueMapJson,
} from '@microquant/contracts/shared/wire_types';
import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import type {
  AllTypes,
  NamedVariable,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { toWireTypesNamedValue } from '@microquant/model/dashboards/utils/converters/wire-types-named-value-converter';
import { cleanSeriesData } from '@microquant/model/dashboards/utils/timeseries-util';
import { isEqual } from 'lodash-es';

/** The code and inputs of the brick editor's last run that came back. */
export interface LastRun {
  code: string;
  valueMap: ValueMapJson;
}

/** The inputs as a run sends them: each one's fixture, or its default where it has none. */
export function encodeInputs(values: NamedVariable[]): ValueMapJson {
  return {
    items: values
      .map((val) => {
        let value: AllTypes = (
          val.fixtureValue === undefined
            ? val.defaultValue === undefined
              ? generateDefault(val.type, val.container)
              : undefined
            : val.fixtureValue
        ) as AllTypes;

        if (val.container === 'series' && val.type === 'unknown') {
          value = cleanSeriesData(value as TableType);
        }

        return value == undefined
          ? undefined
          : toWireTypesNamedValue({
              ...val,
              value,
            } as NamedVariable);
      })
      .filter((val) => val != undefined) as NamedValueJson[],
  };
}

/**
 * Whether a save runs the brick: when the saved code hasn't been run with these inputs, so
 * that its results and the inputs' fixtures are the saved brick's. Not for a new brick, which is
 * navigated to, nor while Run is disabled.
 */
export function runsOnSave({
  lastRun,
  code,
  values,
  isNew,
  runDisabled,
}: {
  lastRun: LastRun | null;
  code: string;
  values: NamedVariable[];
  isNew: boolean;
  runDisabled: boolean;
}): boolean {
  if (isNew || runDisabled) {
    return false;
  }
  if (
    lastRun === null ||
    lastRun.code.replaceAll('\r\n', '\n') !== code.replaceAll('\r\n', '\n')
  ) {
    return true;
  }
  try {
    return !isEqual(lastRun.valueMap, encodeInputs(values));
  } catch {
    // inputs that can't be encoded: the run says so
    return true;
  }
}
