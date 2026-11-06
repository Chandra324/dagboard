// What a brick takes and gives, and where it's kept, as the bricks list shows them.
import { t } from '@microquant/model/core/i18n/locale';
import { displayRef, isOfficial } from '@microquant/contracts/names';
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import type { DataTypeJson } from '@microquant/contracts/shared/type_system';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { fromDataType } from '@microquant/model/dashboards/utils/converters/data-type-converter';

import { functionRef, type FunctionInfo } from './fn-utils.ts';

/**
 * A slot's type as the graph's and the Replace dialog's words name it, such as `float series`: a
 * scalar's type alone, and a container's alone where its values' type is unknown, as a DataFrame's is.
 */
export function slotType(slot: Pick<NamedVariable, 'type' | 'container'>): string {
  if (slot.container === 'scalar') return slot.type;
  return slot.type === 'unknown'
    ? slot.container
    : `${slot.type} ${slot.container}`;
}

/** A slot of a brick: its name and its type. */
export interface Slot {
  name: string;
  type: string;
}

/** What a brick takes and gives. */
export interface BrickSignature {
  inputs: Slot[];
  outputs: Slot[];
}

// A slot's type from its data type, or `unknown` for one the app can't read
const typeOf = (dataType: DataTypeJson | undefined): string => {
  try {
    return dataType === undefined ? 'unknown' : slotType(fromDataType(dataType));
  } catch {
    return 'unknown';
  }
};

/** The inputs and the outputs of the brick that `fn` describes, with their types. */
export function brickSignature(fn: FunctionMetadataJson): BrickSignature {
  return {
    inputs: (fn.inputs ?? []).map((input) => ({
      name: input.name ?? '',
      type: typeOf(input.spec?.dataType),
    })),
    outputs: (fn.outputs ?? []).map((output) => ({
      name: output.name ?? '',
      type: typeOf(output.dataType),
    })),
  };
}

/**
 * A signature in one line, such as `ts: float series, period: int → trend: float series`, or
 * nothing for a brick with neither inputs nor outputs. A slot with no name, such as the one value
 * a brick returns, is its type alone: `x: float → int`.
 */
export function signatureText({ inputs, outputs }: BrickSignature): string {
  if (inputs.length === 0 && outputs.length === 0) return '';
  const slots = (list: Slot[]) =>
    list
      .map(({ name, type }) => (name === '' ? type : `${name}: ${type}`))
      .join(', ');
  return `${slots(inputs)} → ${slots(outputs)}`;
}

/**
 * Where a brick is kept, from the outside in: its source, such as the user's own workspace,
 * `microquant`, a single-user source or an org's bucket; the library within it, such as
 * `brickutils`, where it has one; and its module, from its module path, such as `txt` for
 * `txt.uppercase`, where it has one.
 */
export interface BrickPlace {
  /** The parts, outside in, as the list's group headers show them. */
  path: string[];
  /** The user's own, which the list shows first. */
  own: boolean;
  /** What the source is, as the brick's origin label said it. */
  about: string;
  /** The brick's own name in its module: `uppercase` for `txt.uppercase`. */
  name: string;
}

/** Where the brick that `fnInfo` names is kept. */
export function brickPlace(fnInfo: FunctionInfo): BrickPlace {
  const dot = fnInfo.name.lastIndexOf('.');
  const module = dot > 0 ? [fnInfo.name.slice(0, dot)] : [];
  const name = fnInfo.name.slice(dot + 1);
  if (fnInfo.type === 'source') {
    return {
      path: [fnInfo.bucket, ...module],
      own: false,
      about: t('From the source {source}, which Settings → Sources lists', {
        source: fnInfo.bucket,
      }),
      name,
    };
  }
  const { origin } = displayRef(functionRef(fnInfo));
  if (fnInfo.type === 'private' || origin === undefined) {
    return {
      path: [t('Your bricks'), ...module],
      own: true,
      about: t('Only you can see this Logic Brick'),
      name,
    };
  }
  return {
    path: [...origin.split(' · '), ...module],
    own: false,
    about:
      fnInfo.type !== 'permanent'
        ? t('A Logic Brick that a user defined: use it with caution')
        : isOfficial(fnInfo)
          ? t("From the app's {library} library", { library: fnInfo.environment })
          : t('From a git repository'),
    name,
  };
}
