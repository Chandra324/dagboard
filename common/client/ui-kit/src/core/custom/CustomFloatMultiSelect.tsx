import { useCallback, useMemo } from 'react';
import { isEqual } from 'lodash-es';

import {
  CustomMultiSelect,
  type CustomMultiSelectProps,
} from './CustomMultiSelect.tsx';

// a number written out: digits with an optional decimal point, and an optional exponent,
// such as `-0.05`, `1.` or `1e-3`
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/**
 * The number `text` writes out, or undefined when it isn't one: unlike parseFloat, `1.2.3` and
 * `12abc` aren't read as 1.2 and 12.
 */
export function parseFloatText(text: string): number | undefined {
  const trimmed = text.trim();
  if (!NUMBER.test(trimmed)) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

const isFloatText = (text: string) => parseFloatText(text) !== undefined;

interface CustomFloatMultiSelectProps
  extends Omit<
    CustomMultiSelectProps,
    'value' | 'onChange' | 'data' | 'inputFilterRegex' | 'canCreate'
  > {
  value: number[];
  onChange?: (value: number[]) => void;
  data?: number[];
}

const CustomFloatMultiSelect = ({
  value,
  data,
  onChange,
  ...rest
}: CustomFloatMultiSelectProps) => {
  // ** global state ** //

  // ** local state ** //
  const stringValue = useMemo(() => value.map(String), [value]);
  const stringData = useMemo(() => data?.map(String) ?? [], [data]);

  // ** local vars ** //

  // ** handlers ** //
  const handleChange = useCallback(
    (stringValues: string[]) => {
      const numberValues = stringValues
        .map(parseFloatText)
        .filter((v) => v !== undefined);

      if (!isEqual(numberValues, value)) {
        onChange?.(numberValues);
      }
    },
    [onChange, value]
  );

  return (
    <CustomMultiSelect
      {...rest}
      value={stringValue}
      onChange={handleChange}
      data={stringData}
      // only the characters a number is written with, signs and exponents included
      inputFilterRegex={/[\d.eE+-]/}
      canCreate={isFloatText}
    />
  );
};
export default CustomFloatMultiSelect;
