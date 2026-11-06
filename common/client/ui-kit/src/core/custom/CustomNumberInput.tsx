// A number field. A decimal one is a text input that reads what's typed or pasted as the
// Float Input does: `1e-5` is 0.00001, a small value isn't rounded, and the chosen formats'
// decimal separator reads as a point. Text that can't be a number, such as `1,234.5` or two
// cells pasted from a spreadsheet, is refused, and the field keeps what it had, rather than
// keeping its digits as another number. A whole-number one, `allowDecimal={false}`, is Mantine's
// NumberInput, whose typing takes digits alone; a paste that isn't plain digits is read the same
// way, so `1.5e3` is 1500, and one that isn't a whole number, such as `12.5`, is refused. A
// whole number stays within what JavaScript holds exactly, 2^53 - 1 either way.
import React, {
  forwardRef,
  useState,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  NumberInput,
  TextInput,
  type MantineSize,
  type TextInputProps,
  type NumberInputProps,
} from '@mantine/core';

import {
  isNumberTyping,
  numberText,
  stepNumber,
  typedNumber,
  useTypedNumber,
} from '../utils/typed-number.ts';

interface CustomNumberInputProps extends NumberInputProps {
  precision?: number;
  value?: string | number;
  onChange?: (value: number | string) => void;
  label?: React.ReactNode;
  placeholder?: string | undefined;
  required?: boolean;
  defaultValue?: number | '';
  max?: number;
  min?: number;
  step?: number;
  size?: MantineSize;
  allowDecimal?: boolean;
  rightSection?: ReactNode;
  'data-tour'?: string;
}

/** `num` within `min` and `max`, where they're given. */
const clamp = (num: number, min?: number, max?: number) =>
  Math.min(max ?? Infinity, Math.max(min ?? -Infinity, num));

const CustomNumberInput = forwardRef<HTMLInputElement, CustomNumberInputProps>(
  (
    {
      value: initValue,
      onChange: initOnChange,
      label,
      placeholder,
      precision = 0,
      required,
      step,
      size,
      styles,
      allowDecimal,
      rightSection,
      disabled,
      variant,
      'data-tour': dataTour,
      ...props
    },
    ref
  ) => {
    const [internalValue, setInternalValue] = useState(initValue);
    const value = initOnChange ? initValue : internalValue;
    const onChange = initOnChange ? initOnChange : setInternalValue;

    if (allowDecimal !== false) {
      return (
        <DecimalInput
          ref={ref}
          data-tour={dataTour}
          value={value}
          onChange={onChange}
          label={label}
          placeholder={placeholder}
          required={required}
          step={step}
          size={size}
          styles={styles as DecimalInputProps['styles']}
          rightSection={disabled ? ' ' : rightSection}
          disabled={disabled}
          variant={variant}
          {...props}
        />
      );
    }

    // A paste that isn't plain digits is read as a number, which goes in when it's a whole one
    const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
      props.onPaste?.(event);
      const text = event.clipboardData.getData('text/plain').trim();
      const negativeRefused = props.allowNegative === false && text.startsWith('-');
      if (/^[+-]?\d+$/.test(text) && !negativeRefused) return;
      event.preventDefault();
      const typed = typedNumber(text);
      if (
        typeof typed === 'number' &&
        Number.isSafeInteger(typed) &&
        !(props.allowNegative === false && typed < 0)
      ) {
        onChange(clamp(typed, props.min, props.max));
      }
    };

    // Typing keeps to whole numbers JavaScript holds exactly, as a paste does: past them, a digit
    // typed would turn the number into another, or into one the wire's int64 can't take
    const isAllowed: NumberInputProps['isAllowed'] = (values) =>
      (values.floatValue === undefined ||
        Number.isSafeInteger(values.floatValue)) &&
      (props.isAllowed?.(values) ?? true);

    return (
      <NumberInput
        data-tour={dataTour}
        ref={ref}
        styles={{
          ...styles,
        }}
        variant={variant}
        decimalScale={precision}
        allowDecimal={allowDecimal}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        label={label}
        required={required}
        withAsterisk={required}
        step={step}
        size={size}
        hideControls={step == 0}
        disabled={disabled}
        rightSection={disabled ? ' ' : rightSection}
        {...props}
        onPaste={onPaste}
        isAllowed={isAllowed}
      />
    );
  }
);
CustomNumberInput.displayName = 'CustomNumberInput';

type DecimalInputProps = Omit<
  CustomNumberInputProps,
  'precision' | 'allowDecimal' | 'onChange'
> & {
  onChange: (value: number | string) => void;
};

/**
 * A decimal field: what it shows is a number, or the text of one being typed, such as `-` or
 * `1e-`, which sends nothing and goes back to the field's value as it blurs. It sends a number,
 * or `''` once emptied. The arrow keys step it by `step`, within `min` and `max`.
 */
const DecimalInput = forwardRef<HTMLInputElement, DecimalInputProps>(
  (
    {
      value,
      onChange,
      onBlur,
      onKeyDown,
      step = 1,
      min,
      max,
      required,
      styles,
      // NumberInput's own, which a text input has no use for
      allowNegative: _allowNegative,
      clampBehavior: _clampBehavior,
      decimalScale: _decimalScale,
      hideControls: _hideControls,
      stepHoldDelay: _stepHoldDelay,
      stepHoldInterval: _stepHoldInterval,
      vars: _vars,
      ...props
    },
    ref
  ) => {
    const outside = typeof value === 'number' && !Number.isNaN(value) ? value : '';
    const [text, setText] = useTypedNumber(outside);

    const change = (next: number | string) => {
      setText(next);
      const typed = typedNumber(next);
      if (typed !== undefined) onChange(typed);
    };

    const blur = (event: FocusEvent<HTMLInputElement>) => {
      if (typedNumber(text) === undefined) setText(outside);
      onBlur?.(event);
    };

    const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      if (props.readOnly || props.disabled) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      const stepped = stepNumber(text, event.key === 'ArrowUp' ? step : -step);
      change(clamp(stepped, min, max));
    };

    return (
      <TextInput
        ref={ref}
        {...(props as TextInputProps)}
        styles={styles as TextInputProps['styles']}
        required={required}
        withAsterisk={required}
        value={numberText(text)}
        onChange={(event) => {
          const next = event.currentTarget.value;
          // Only what can start a number goes in: other text leaves the field as it was
          if (isNumberTyping(next)) change(next);
        }}
        onBlur={blur}
        onKeyDown={keyDown}
        inputMode="decimal"
        autoComplete="off"
      />
    );
  }
);
DecimalInput.displayName = 'DecimalInput';

export default CustomNumberInput;
