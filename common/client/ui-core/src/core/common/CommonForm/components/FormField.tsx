import { t } from '@microquant/model/core/i18n/locale';
import { useMemo, type ReactNode } from 'react';
import { Input, Text, type MantineStyleProps } from '@mantine/core';
import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import { CommonInfoIndicator } from '@microquant/ui-kit/core/common/CommonInfoIndicator.tsx';
import AppErrorBoundary from '@microquant/ui-kit/core/custom/CustomErrorBoundry.tsx';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';

import {
  renderFieldInput,
  type CommonInputProps,
  type InputType,
} from './FieldInput.tsx';

type ContainerType = FormVariable['container'];
type ScalarType = FormVariable['type'];

const inputComponentRegistry: Partial<
  Record<
    ContainerType,
    Partial<Record<ScalarType, (optional: boolean) => InputType>>
  >
> = {
  scalar: {
    str: (o) => (o ? 'select' : 'text-input'),
    int: () => 'int-input',
    float: () => 'float-input',
    bool: () => 'switch',
    json: () => 'json-input',
    select: () => 'select',
    color: () => 'color-input',
    bytes: () => 'file-input',
    floatSlider: () => 'float-slider',
    intSlider: () => 'int-slider',
    checkbox: () => 'checkbox',
    autocomplete: () => 'auto-complete',
    markdown: () => 'markdown',
    html: () => 'html',
    date: () => 'date',
    datetime: () => 'date-time',
    segmentedControl: () => 'segmented-control',
    nonInput: () => 'non-input',
    groupedSelect: () => 'grouped-select',
  },
  array: {
    str: () => 'multi-select',
    float: () => 'float-multi-select',
    select: () => 'multi-select',
    color: () => 'color-multi-select',
    checkboxGroup: () => 'checkbox-group',
  },
  scalarmap: {
    str: () => 'scalar-map',
    int: () => 'scalar-map',
    float: () => 'scalar-map',
    bool: () => 'scalar-map',
    datetime: () => 'scalar-map',
    bytes: () => 'scalar-map',
  },
  multimap: {
    str: () => 'multi-map',
    int: () => 'multi-map',
    float: () => 'multi-map',
    bool: () => 'multi-map',
    datetime: () => 'multi-map',
    bytes: () => 'multi-map',
  },
} as const;

/** The input a field gets from its type and container, or null when the form has none for them. */
export function getInputType(field: FormVariable): {
  inputType: InputType | null;
  defaultValue: unknown;
} {
  const { type, container, defaultValue: fieldDefaultValue } = field;

  const fieldValIsOptional = fieldDefaultValue !== undefined;

  const defaultValue = generateDefault(type, container);

  if (container === 'series')
    return { inputType: 'series-table', defaultValue };
  if (container === 'dataframe')
    return { inputType: 'dataframe-table', defaultValue };

  return {
    inputType:
      inputComponentRegistry[container]?.[type]?.(fieldValIsOptional) || null,
    defaultValue,
  };
}

interface FormFieldProps {
  field: FormVariable;
  value: unknown;
  error?: string | null;
  readOnly?: boolean;
  autoFocus?: boolean;
  onChange: (name: string, newValue: unknown) => void;
  onBlur?: (name: string) => void;
  withTypeHints?: boolean; // will show data type indicators in label
  sectionsDefaultClosed?: boolean; // if true, all accordion sections start closed
  styleProps?: MantineStyleProps;
  // a series' or dataframe's table: what shows under it in its accordion, and whether its header is padded
  tableProps?: { footer?: ReactNode; insetHeader?: boolean };
}

export function FormField(props: FormFieldProps) {
  return (
    <AppErrorBoundary
      alternative={(error) => (
        <BrokenField label={props.field.label} message={error?.message} />
      )}
    >
      <FormFieldContents {...props} />
    </AppErrorBoundary>
  );
}

/** What a field shows when its input fails: its label, over a disabled input that says why. */
function BrokenField({ label, message }: { label?: string; message?: string }) {
  return (
    <Input.Wrapper label={label}>
      <Input
        placeholder={
          message ? t('Error: {title}', { title: message }) : t('An error occurred')
        }
        error={true}
        disabled={true}
      />
    </Input.Wrapper>
  );
}

/**
 * A field's label: its name, unless it has a label, followed by its type and container where the
 * form shows type hints, and with the field's info beside it.
 */
function fieldLabel(field: FormVariable, withTypeHints?: boolean): ReactNode {
  const { name, label, type, container, info } = field;
  let rawLabel: ReactNode = label ?? name;

  if (withTypeHints) {
    rawLabel = (
      <Text
        size="sm"
        c="dimmed"
        // this class name is needed so custom inputs can target it when in an error state
        className="type-hint"
      >
        {rawLabel}
        {rawLabel ? ': ' : ''}
        <Text span c="dimmed" size="xs" className="type-hint">
          {`${type} (${container})`}
        </Text>
      </Text>
    );
  }

  if (info) {
    rawLabel = (
      <CommonInfoIndicator info={{ title: label ?? name, ...info }}>
        {rawLabel}
      </CommonInfoIndicator>
    );
  }

  return rawLabel;
}

function FormFieldContents({
  field,
  value,
  error,
  readOnly = false,
  autoFocus = false,
  withTypeHints,
  sectionsDefaultClosed,
  onChange,
  onBlur,
  styleProps = {},
  tableProps,
}: FormFieldProps) {
  const { name, label, type, container, info, disabled } = field;

  const { inputType, defaultValue } = getInputType(field);

  const formattedLabel = useMemo(
    () => fieldLabel(field, withTypeHints),
    // the parts of the field that the label shows
    [type, container, label, name, withTypeHints, info]
  );

  const common = useMemo<CommonInputProps>(
    () => ({
      ...styleProps,
      disabled,
      readOnly,
      label: formattedLabel,
      error: error,
      'data-tour': `form-${name}`,
      onBlur: () => onBlur?.(name),
      ...(autoFocus
        ? {
            'data-autofocus': autoFocus,
          }
        : {}),
    }),
    [
      disabled,
      readOnly,
      formattedLabel,
      name,
      error,
      autoFocus,
      onBlur,
      styleProps,
    ]
  );

  if (!inputType) {
    return (
      <CustomTextInput
        disabled
        label={t('Error')}
        value={`Unhandled input (data: ${JSON.stringify(
          field
        )}, value: ${JSON.stringify(value)})`}
      />
    );
  }

  return renderFieldInput(inputType, {
    field,
    value,
    defaultValue,
    common,
    readOnly,
    sectionsDefaultClosed,
    tableProps,
    onChange: (newValue) => onChange(name, newValue),
  });
}
