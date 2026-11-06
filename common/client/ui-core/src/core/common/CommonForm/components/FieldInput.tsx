import { t } from '@microquant/model/core/i18n/locale';
import type { ChangeEvent, ReactNode } from 'react';
import {
  Autocomplete,
  Checkbox,
  Group,
  Input,
  Select,
  Slider,
  Switch,
  Textarea,
  type MantineStyleProps,
} from '@mantine/core';
import { normalizeStringMap } from '@microquant/model/core/custom/ScalarMapInput/utils/normalize';
import type {
  Any,
  MultiMap,
  ScalarMapValueTypes,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { cleanSeriesData } from '@microquant/model/dashboards/utils/timeseries-util';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import CustomColorInput from '@microquant/ui-kit/core/custom/CustomColorInput.tsx';
import { CustomColorMultiSelect } from '@microquant/ui-kit/core/custom/CustomColorMultiSelect.tsx';
import CustomDate from '@microquant/ui-kit/core/custom/CustomDate.tsx';
import CustomDateTime from '@microquant/ui-kit/core/custom/CustomDateTime.tsx';
import { CustomFileInput } from '@microquant/ui-kit/core/custom/CustomFileInput.tsx';
import CustomFloatMultiSelect from '@microquant/ui-kit/core/custom/CustomFloatMultiSelect.tsx';
import CustomJsonInput from '@microquant/ui-kit/core/custom/CustomJsonInput.tsx';
import {
  CustomMultiSelect,
  type CustomComboboxItem,
} from '@microquant/ui-kit/core/custom/CustomMultiSelect.tsx';
import CustomNumberInput from '@microquant/ui-kit/core/custom/CustomNumberInput.tsx';
import CustomSegmentedControl from '@microquant/ui-kit/core/custom/CustomSegmentedControl.tsx';
import CustomSelect from '@microquant/ui-kit/core/custom/CustomSelect.tsx';
import { CustomTableCreatorInput } from '@microquant/ui-kit/core/custom/CustomTableCreator/CustomTableCreatorInput.tsx';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';
import { MultiMapInput } from '@microquant/ui-kit/core/custom/MultiMapInput.tsx';
import { ScalarMapInput } from '@microquant/ui-kit/core/custom/ScalarMapInput/ScalarMapInput.tsx';
import { CustomRichTextEditorInput } from '@microquant/widgets/shared/custom/CustomRichTextEditor.tsx';
import {
  fromTableType,
  toTableType,
} from '@microquant/widgets/shared/utils/table-converter.ts';

import {
  multiSelectOptions,
  numberMultiSelectOptions,
  preventsDeselect,
  selectOptions,
} from './field-options.ts';

/** The input a form field shows, chosen from its type and container. */
export type InputType =
  | 'text-input'
  | 'int-input'
  | 'float-input'
  | 'switch'
  | 'json-input'
  | 'select'
  | 'color-input'
  | 'file-input'
  | 'multi-select'
  | 'color-multi-select'
  | 'grouped-select'
  | 'non-input'
  | 'text-area'
  | 'float-slider'
  | 'int-slider'
  | 'segmented-control'
  | 'checkbox'
  | 'auto-complete'
  | 'markdown'
  | 'html'
  | 'date'
  | 'date-time'
  | 'float-multi-select'
  | 'series-table'
  | 'dataframe-table'
  | 'checkbox-group'
  | 'scalar-map'
  | 'multi-map';

/** The props that every input of a form gets: its label, error, state and tour anchor. */
export type CommonInputProps = MantineStyleProps & {
  disabled?: boolean;
  readOnly: boolean;
  label: ReactNode;
  error?: string | null;
  'data-tour': string;
  'data-autofocus'?: boolean;
  onBlur: () => void;
};

/** What an input needs to show a field's value and report a new one. */
export interface FieldInputProps {
  field: FormVariable;
  value: unknown;
  /** The empty value of the field's type, shown while it has no value */
  defaultValue: unknown;
  common: CommonInputProps;
  readOnly: boolean;
  sectionsDefaultClosed?: boolean;
  tableProps?: { footer?: ReactNode; insetHeader?: boolean };
  onChange: (newValue: unknown) => void;
}

type RenderInput = (props: FieldInputProps) => ReactNode;

// Text

const textInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <CustomTextInput
    {...common}
    value={(value as string) ?? defaultValue}
    onChange={(e: ChangeEvent<HTMLInputElement>) => {
      onChange(e.currentTarget.value);
    }}
    placeholder={field.placeholder}
    withAsterisk={field.required}
  />
);

const textArea: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <Textarea
    {...common}
    value={(value as string) ?? defaultValue}
    onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
      onChange(e.currentTarget.value);
    }}
    placeholder={field.placeholder}
    autosize
    maxRows={4}
    withAsterisk={field.required}
  />
);

const jsonInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <CustomJsonInput
    {...common}
    value={(value as string) ?? defaultValue}
    onChange={(newJson: string) => onChange(newJson)}
    placeholder={field.placeholder}
    withAsterisk={field.required}
  />
);

const richTextInput =
  (valueFormat: 'markdown' | 'html'): RenderInput =>
  ({ field, value, defaultValue, common, onChange }) => (
    <CustomRichTextEditorInput
      {...common}
      value={(value as string) ?? defaultValue}
      onChange={(newValue: string) => onChange(newValue)}
      required={field.required}
      valueFormat={valueFormat}
    />
  );

const autocompleteInput: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  onChange,
}) => (
  <Autocomplete
    {...common}
    key={field.label}
    value={(value as string) ?? defaultValue}
    onChange={(value) => {
      onChange(value);
    }}
    data={field.options}
    placeholder={field.placeholder}
    required={field.required}
  />
);

// Numbers

const NUMBER_FORMATS = {
  int: { allowDecimal: false, precision: 0, step: 1 },
  float: { allowDecimal: true, precision: 12, step: 0.01 },
} as const;

const numberInput =
  (format: keyof typeof NUMBER_FORMATS): RenderInput =>
  ({ field, value, defaultValue, common, onChange }) => {
    const { allowDecimal, precision, step } = NUMBER_FORMATS[format];
    return (
      <CustomNumberInput
        {...common}
        value={(value as number) ?? defaultValue}
        onChange={(num: string | number) => {
          onChange(num);
        }}
        placeholder={field.placeholder}
        required={field.required}
        allowDecimal={allowDecimal}
        precision={precision}
        step={field.step ?? step}
        withAsterisk={field.required}
      />
    );
  };

// A slider shows its label above it, in a wrapper, and is disabled by itself
const sliderInput: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  readOnly,
  onChange,
}) => {
  const { disabled, ...wrapperProps } = common;
  return (
    <Input.Wrapper {...wrapperProps} labelElement="div">
      <Slider
        label={(val) => val}
        defaultValue={(value as number) ?? defaultValue}
        onChangeEnd={(value) => onChange(value)}
        min={field.min}
        max={field.max}
        step={field.step}
        disabled={disabled}
        // read-only, it can't leave its value
        marks={readOnly ? [{ value: value as number }] : undefined}
        restrictToMarks={readOnly}
      />
    </Input.Wrapper>
  );
};

const numberMultiSelect: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  onChange,
}) => {
  const values = (value as number[]) ?? (defaultValue as number[]);
  return (
    <CustomFloatMultiSelect
      {...common}
      value={values}
      onChange={(newArr) => onChange(newArr)}
      data={numberMultiSelectOptions(field.options, values)}
      placeholder={field.placeholder}
      creatable={field.creatable ?? true}
      required={field.required}
    />
  );
};

// Choices

const selectInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => {
  const selected = (value as string) ?? defaultValue;
  return (
    <CustomSelect
      {...common}
      value={selected as string}
      onChange={(newVal) => onChange(newVal)}
      data={selectOptions(field.options, selected as string)}
      placeholder={field.placeholder}
      preventDeselect={preventsDeselect(field)}
      withAsterisk={field.required}
      creatable={field.creatable ?? true}
    />
  );
};

const groupedSelect: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <Select
    {...common}
    value={(value as string) ?? defaultValue}
    onChange={(newVal) => onChange(newVal)}
    data={field.options as CustomComboboxItem[]}
    placeholder={field.placeholder}
    allowDeselect={field.allowDeselect}
    withAsterisk={field.required}
    required={field.required}
    searchable
    nothingFoundMessage={t('No options found')}
  />
);

const multiSelect: RenderInput = ({ field, value, defaultValue, common, onChange }) => {
  const values = (value as string[]) || (defaultValue as string[]);
  return (
    <CustomMultiSelect
      {...common}
      value={values}
      onChange={(newArr) => onChange(newArr)}
      data={multiSelectOptions(field.options, values)}
      placeholder={field.placeholder}
      creatable={field.creatable ?? true}
      required={field.required}
    />
  );
};

// A segmented control shows its label above it, in a wrapper, and is disabled and read-only by
// itself
const segmentedControl: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  onChange,
}) => {
  const { disabled, readOnly, ...wrapperProps } = common;
  return (
    <Input.Wrapper {...wrapperProps}>
      <CustomSegmentedControl
        value={(value as string) ?? defaultValue}
        onChange={(value) => {
          onChange(value);
        }}
        data={[...((field.options || []) as CustomComboboxItem[])]}
        disabled={disabled}
        readOnly={readOnly}
      />
    </Input.Wrapper>
  );
};

// HTML checkboxes ignore readOnly, so the switch and the checkboxes ignore a change themselves
// while read-only: https://github.com/orgs/mantinedev/discussions/7131

const switchInput: RenderInput = ({ value, defaultValue, common, onChange }) => (
  <Switch
    {...common}
    checked={Boolean(value) ?? defaultValue}
    onChange={(e: ChangeEvent<HTMLInputElement>) => {
      if (common.readOnly) return;

      onChange(e.currentTarget.checked);
    }}
  />
);

const checkbox: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  readOnly,
  onChange,
}) => (
  <Checkbox
    {...common}
    key={field.label}
    checked={Boolean(value) ?? defaultValue}
    onChange={(e) => {
      if (readOnly) return;

      onChange(e.currentTarget.checked);
    }}
  />
);

const checkboxGroup: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  readOnly,
  onChange,
}) => (
  <Checkbox.Group
    {...common}
    value={(value ?? defaultValue) as string[]}
    onChange={(newValues) => {
      if (readOnly) return;

      onChange(newValues);
    }}
    withAsterisk={field.required}
  >
    <Group>
      {(field.options as CustomComboboxItem[])?.map(({ label, value }) => (
        <Checkbox
          data-tour={`form-${label}`}
          key={value}
          label={label}
          value={value}
          disabled={field.disabled}
        />
      ))}
    </Group>
  </Checkbox.Group>
);

// Colors

const colorInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <CustomColorInput
    {...common}
    defaultValue={(value as string) ?? defaultValue}
    onChangeEnd={(clr: string) => onChange(clr)}
    placeholder={field.placeholder}
    swatchVariant={field.swatchVariant}
  />
);

const colorMultiSelect: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  onChange,
}) => (
  <CustomColorMultiSelect
    {...common}
    value={(value as string[]) ?? defaultValue}
    onChange={(newArr) => onChange(newArr)}
    min={field.min}
    max={field.max}
  />
);

// Dates

const dateInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <CustomDate
    {...common}
    value={(value ?? defaultValue) as Date | null}
    onChange={(date) => {
      onChange(date);
    }}
    required={field.required}
  />
);

const dateTimeInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <CustomDateTime
    {...common}
    value={(value ?? defaultValue) as Date | null}
    onChange={(date) => {
      onChange(date);
    }}
    required={field.required}
  />
);

// Files

const fileInput: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <CustomFileInput
    {...common}
    accept={field.accept}
    value={(value as Any) ?? defaultValue}
    onChange={(file) => onChange(file)}
    // the label as text, without the type hints the field's label shows
    downloadName={field.label ?? field.name}
    placeholder={field.placeholder}
    rightSectionWidth={field.rightSectionWidth}
    withAsterisk={field.required}
  />
);

// Maps

const scalarMap: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <ScalarMapInput
    {...common}
    value={normalizeStringMap((value as string[]) ?? defaultValue)}
    valueType={field.type as ScalarMapValueTypes}
    onChange={(newVal) => onChange(newVal)}
    disableKeys={field.disableKeys}
    disableValues={field.disableValues}
    allowAddEntry={field.allowAddEntry}
    allowRemoveEntry={field.allowRemoveEntry}
    valueSuggestions={[...(field.valueSuggestions || [])]}
    uniqueKeys
  />
);

const multiMap: RenderInput = ({ field, value, defaultValue, common, onChange }) => (
  <MultiMapInput
    {...common}
    value={(value as MultiMap) ?? defaultValue}
    valueType={field.type as ScalarMapValueTypes}
    onChange={(newVal) => onChange(newVal)}
    disableKeys={field.disableKeys}
    disableValues={field.disableValues}
    allowAddEntry={field.allowAddEntry}
    allowRemoveEntry={field.allowRemoveEntry}
    valueSuggestions={[...(field.valueSuggestions || [])]}
  />
);

// Tables: a series is a table of an index and one value column, whose type is the field's

const seriesTable: RenderInput = ({
  field,
  value,
  defaultValue,
  common,
  sectionsDefaultClosed,
  tableProps,
  onChange,
}) => {
  const table: TableType = (value as TableType) ?? defaultValue;
  const { data, columns } = fromTableType(cleanSeriesData(table));
  return (
    <CustomTableCreatorInput
      {...common}
      data={data}
      variant="time-series"
      columns={columns}
      defaultIsOpen={!sectionsDefaultClosed}
      {...tableProps}
      onDataChange={(newData) => onChange(toTableType({ data: newData, columns }))}
      onColumnsChange={(newColumns) => {
        onChange(toTableType({ data, columns: newColumns }));
      }}
      columnOptions={{
        firstValueColForcedDataType: field.type === 'unknown' ? undefined : field.type,
      }}
    />
  );
};

const dataframeTable: RenderInput = ({
  value,
  defaultValue,
  common,
  sectionsDefaultClosed,
  tableProps,
  onChange,
}) => {
  const table: TableType = (value as TableType) ?? defaultValue;
  const { data, columns } = fromTableType(table);
  return (
    <CustomTableCreatorInput
      {...common}
      variant="data-frame"
      data={data}
      columns={columns}
      defaultIsOpen={!sectionsDefaultClosed}
      {...tableProps}
      onDataChange={(newData) => onChange(toTableType({ data: newData, columns }))}
      onColumnsChange={(newColumns) => {
        onChange(toTableType({ data, columns: newColumns }));
      }}
    />
  );
};

// A field that only shows content, such as a note, takes no value
const nonInput: RenderInput = ({ field }) => field.component || null;

const INPUTS: Record<InputType, RenderInput> = {
  'text-input': textInput,
  'text-area': textArea,
  'json-input': jsonInput,
  markdown: richTextInput('markdown'),
  html: richTextInput('html'),
  'auto-complete': autocompleteInput,
  'int-input': numberInput('int'),
  'float-input': numberInput('float'),
  'int-slider': sliderInput,
  'float-slider': sliderInput,
  'float-multi-select': numberMultiSelect,
  select: selectInput,
  'grouped-select': groupedSelect,
  'multi-select': multiSelect,
  'segmented-control': segmentedControl,
  switch: switchInput,
  checkbox,
  'checkbox-group': checkboxGroup,
  'color-input': colorInput,
  'color-multi-select': colorMultiSelect,
  date: dateInput,
  'date-time': dateTimeInput,
  'file-input': fileInput,
  'scalar-map': scalarMap,
  'multi-map': multiMap,
  'series-table': seriesTable,
  'dataframe-table': dataframeTable,
  'non-input': nonInput,
};

/**
 * The input of `inputType` for a field. It's called as a function, not rendered as a component,
 * so that the input is the field's own element, and an input that stays the same kind of element
 * when the field's type changes, such as a number input, keeps its state.
 */
export function renderFieldInput(inputType: InputType, props: FieldInputProps): ReactNode {
  return INPUTS[inputType](props);
}
