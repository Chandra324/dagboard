import type { ValueSchema } from '@microquant/contracts/json-schema';

import type { Layout } from './DashboardWrapper.ts';
import type { SettingInfo } from './Setting.ts';

// api.ts / MqwireTypesAny
export type Any = {
  typeRef: string;
  value: string;
};

// Map type strings to actual TypeScript types
export type ScalarTypeMap = {
  str: string;
  int: number;
  float: number;
  bool: boolean;
  color: string;
  css: string;
  markdown: string;
  html: string;
  json: string;
  select: string;
  bytes: Any;
  date: Date;
  datetime: Date;
  unknown: null;
  floatSlider: number;
  intSlider: number;
  segmentedControl: string;
  checkbox: boolean;
  autocomplete: string;
  nonInput: null;
  checkboxGroup: string;
  groupedSelect: string;
};

export type ScalarType = keyof ScalarTypeMap;
export type ScalarTypeValues = {
  [T in ScalarType]: ScalarTypeMap[T];
}[ScalarType];
export type ColumnType<T extends ScalarType> = {
  name: string;
  type: T;
  isIndex?: boolean;
  values: (ScalarTypeMap[T] | null)[];
};
// This is a helper type b/c typescript does not allow ColumnType<? extends ScalarType> for any valid types
export type AnyColumnType = {
  [K in ScalarType]: ColumnType<K>;
}[ScalarType];
export type TableType = AnyColumnType[];

export type ScalarMapValueTypes =
  | 'str'
  | 'int'
  | 'float'
  | 'bool'
  | 'datetime'
  | 'bytes';

export type ScalarMapValueType = ScalarTypeMap[ScalarMapValueTypes] | null;
export type ScalarMapEntry = [string, ScalarMapValueType];
/** @type [string, 'str' | 'int' | 'float' | 'bool' | 'datetime' | 'bytes'][] */
export type ScalarMap = ScalarMapEntry[];

type MultiMapValueType = ScalarTypeMap[ScalarMapValueTypes] | null;
type MultiMapEntry = [string, MultiMapValueType];
/** Same as ScalarMap, but duplicate keys are allowed */
export type MultiMap = MultiMapEntry[];

export type ContainerType =
  | 'scalar'
  | 'array'
  | 'series'
  | 'dataframe'
  | 'multimap'
  | 'scalarmap';

// Utility type that converts a JSON schema to TypeScript types
export type ConvertToType<
  T extends ScalarType,
  C extends ContainerType,
> = C extends 'array'
  ? readonly ScalarTypeMap[T][]
  : C extends 'series'
    ? TableType
    : C extends 'dataframe'
      ? TableType
      : C extends 'multimap'
        ? MultiMap
        : C extends 'scalarmap'
          ? ScalarMap
          : ScalarTypeMap[T] | null;

export type AllTypes = {
  [K in ScalarType]: {
    [C in ContainerType]: ConvertToType<K, C>;
  }[ContainerType];
}[ScalarType]; // This creates a union of VariableBase for each possible VarType

/**
 * The parts of a variable that only a form shows, typed by the UI that renders them: an option's
 * label, a non-input's content, the colour input's swatches and the file input's width, and
 * whether the form's own code may check the value (`checks`: `unknown` allows `isValid`, `never`
 * doesn't). The model has no UI, so its own variables have string labels and none of the rest
 * (`PlainUi`). A UI layer types them with its own components, and takes the model's variables
 * wherever it takes its own.
 */
export type VariableUi = {
  optionLabel: unknown;
  component: unknown;
  swatchVariant: unknown;
  rightSectionWidth: unknown;
  checks: unknown;
};

/**
 * A variable's UI parts with no UI: what widget configs and dagboards hold. They are data, which
 * JSON can hold, so they have no components and no functions: their rules are a `schema`.
 */
export type PlainUi = {
  optionLabel: string;
  component: never;
  swatchVariant: never;
  rightSectionWidth: never;
  checks: never;
};

interface VariableBase<
  T extends ScalarType,
  C extends ContainerType,
  U extends VariableUi,
> {
  name: string;
  label?: string; // optional display label (defaults to name)
  type: T;
  container: C;
  value?: ConvertToType<T, C>;
  defaultValue?: ConvertToType<T, C>;
  fixtureValue?: ConvertToType<T, C>;
  /**
   * The rules the value must meet beyond its type's own, as a JSON Schema, such as a
   * pattern for a string. `variableError` checks both.
   */
  schema?: ValueSchema;
  /** A UI form's own check of the value, as code. A widget config or a dagboard has a `schema`. */
  isValid?: U['checks'] & ((value: ConvertToType<T, C>) => string | undefined);
  info?: SettingInfo;
  section?: string; // wraps fields in an accordion
  group?: string; // wraps fields in a Fieldset
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;

  // select / multi-select / segmented control
  options?:
    | readonly {
        value: string;
        // segmented-control only label can be a UI element, rest must be string
        label: U['optionLabel'] | string;
        disabled?: boolean;
      }[]
    // grouped select
    | { group: string; items: { value: string; label: string }[] }[]
    | string[];
  creatable?: boolean;
  clearable?: boolean;
  allowDeselect?: boolean;

  // string map
  valueSuggestions?: readonly string[];
  disableKeys?: boolean;
  disableValues?: boolean;
  allowAddEntry?: boolean;
  allowRemoveEntry?: boolean;

  // sliders
  min?: number;
  max?: number;
  step?: number;

  // file input
  accept?: string;
  rightSectionWidth?: U['rightSectionWidth'];

  // color input
  swatchVariant?: U['swatchVariant'];

  // color multi-select
  minColors?: number;
  maxColors?: number;

  // non-input
  component?: U['component'];
}

export type NamedVariable<U extends VariableUi = PlainUi> = {
  [K in ScalarType]: {
    [C in ContainerType]: VariableBase<K, C, U>;
  }[ContainerType];
}[ScalarType]; // This creates a union of VariableBase for each possible VarType

/** A variable with any UI parts: a model variable, or a UI layer's. */
export type AnyVariable = NamedVariable<VariableUi>;

// Utility type that converts a readonly Setting array to a TypeScript object
export type VarToProps<S extends readonly AnyVariable[]> = {
  [K in S[number]['name']]: ConvertToType<
    Extract<S[number], { name: K }>['type'],
    Extract<S[number], { name: K }>['container']
  >;
};

interface WidgetConfigBase {
  subType: string;
  icon: string;
  inputs: readonly NamedVariable[];
  outputs: readonly NamedVariable[];
  settings: readonly NamedVariable[];
}

/** An input widget, which layout mode places in an input panel. Its outputs are its value. */
interface InputWidgetConfig extends WidgetConfigBase {
  kind: 'input';
  layout?: never;
}

/**
 * A visualization widget, which layout mode places in an output panel's grid at its layout. Its outputs, when it has
 * any, are what it sends back, which make it act as an input too.
 */
interface VisualizationWidgetConfig extends WidgetConfigBase {
  kind: 'visualization';
  layout: Layout;
}

export type WidgetConfig = InputWidgetConfig | VisualizationWidgetConfig;

export type WidgetKind = WidgetConfig['kind'];

/** The config of a widget of kind K. */
export type WidgetConfigOf<K extends WidgetKind> = Extract<
  WidgetConfig,
  { kind: K }
>;

// Full props type based on JSON configuration
export type WidgetProps<C extends WidgetConfig> = {
  label: string;
  disabled: boolean;
  required: boolean;
  settings: VarToProps<C['settings']>;
  inputs: VarToProps<C['inputs']>;
  outputs: VarToProps<C['outputs']>;
  onWidgetUpdate: (outputs: VarToProps<C['outputs']>) => void;
};
