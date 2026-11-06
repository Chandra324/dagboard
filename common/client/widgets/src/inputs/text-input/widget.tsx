import { useEffect, useState } from 'react';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';
import { COMMON_DEBOUNCE } from '@microquant/ui-kit/core/utils/constants.ts';

import type { TextInputWidgetProps } from './config.ts';

export default function TextInputWidget({
  label,
  outputs,
  disabled,
  required,
  onWidgetUpdate,
}: TextInputWidgetProps) {
  const text = outputs[''];
  const onChange = (val: string) => {
    onWidgetUpdate({ ...outputs, '': val });
  };

  return (
    <DebounceWrapper
      label={label}
      value={text || ''}
      onChange={onChange}
      disabled={disabled}
      required={required}
    />
  );
}

function DebounceWrapper({
  label,
  value: initValue,
  disabled,
  required,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  required: boolean;
  onChange: (newVal: string) => void;
}) {
  const [value, setValue] = useState(initValue);

  useEffect(() => {
    setValue(initValue);
  }, [initValue]);
  useEffect(() => {
    if (initValue !== value) {
      const to = setTimeout(() => {
        onChange(value);
      }, COMMON_DEBOUNCE);
      return () => clearTimeout(to);
    }
  }, [onChange, value, initValue]);

  return (
    <CustomTextInput
      data-tour={`text-input-widget-${label}`}
      label={label}
      value={value}
      onChange={(e) => {
        setValue(e.currentTarget.value);
      }}
      disabled={disabled}
      required={required}
    />
  );
}
