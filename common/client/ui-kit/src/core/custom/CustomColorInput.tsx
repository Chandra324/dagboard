import type { ReactNode } from 'react';
import { ColorInput, DEFAULT_THEME } from '@mantine/core';

import { COLOR_HEX } from '../utils/constants.ts';

const displayIdx = 5;
const COLOR_ORDER = [
  'red',
  'pink',
  'grape',
  'violet',
  'indigo',
  'blue',
  'cyan',
  'customPrimary',
  'teal',
  'green',
  'lime',
  'yellow',
  'orange',
];
const multiSwatches = COLOR_ORDER.map((color) => COLOR_HEX[color]![displayIdx]);

export const SWATCH_VARIANT_MAP = {
  multi: multiSwatches,
  dark: ['#ffffff', ...DEFAULT_THEME.colors.dark, '#000000'],
  gray: ['#ffffff', ...DEFAULT_THEME.colors.gray, '#000000'],
} as const;

interface Props {
  value?: string;
  onChange?: (color: string) => void;
  onChangeEnd?: (color: string) => void;
  onBlur?: () => void;
  label?: string | ReactNode;
  placeholder?: string;
  error?: string | null;
  disabled?: boolean;
  disallowInput?: boolean;
  withPicker?: boolean;
  defaultValue?: string;
  swatchVariant?: keyof typeof SWATCH_VARIANT_MAP;
  readOnly?: boolean;
  'data-autofocus'?: boolean;
}

export default function CustomColorInput({
  value: selectedColor,
  onChange,
  onChangeEnd,
  onBlur,
  label,
  placeholder,
  disabled,
  error,
  disallowInput,
  withPicker,
  defaultValue,
  swatchVariant = 'multi',
  readOnly,
  'data-autofocus': dataAutofocus = false,
}: Props) {
  return (
    <ColorInput
      label={label}
      value={selectedColor}
      onChange={onChange}
      onChangeEnd={onChangeEnd}
      onBlur={onBlur}
      placeholder={placeholder}
      swatches={SWATCH_VARIANT_MAP[swatchVariant] as string[]}
      disabled={disabled}
      error={error}
      disallowInput={disallowInput}
      withPicker={withPicker}
      defaultValue={defaultValue}
      readOnly={readOnly}
      {...(dataAutofocus ? { 'data-autofocus': true } : {})}
    />
  );
}
