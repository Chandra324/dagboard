import React, { forwardRef } from 'react';
import { TextInput, type TextInputProps } from '@mantine/core';

interface CustomTextInputProps extends TextInputProps {
  label?: React.ReactNode;
  icon?: React.ReactNode;
  rightSection?: React.ReactNode;
  error?: React.ReactNode;
  withAsterisk?: boolean;
  'data-tour'?: string;
}

const CustomTextInput = forwardRef<HTMLInputElement, CustomTextInputProps>(
  (
    {
      label,
      icon,
      labelProps,
      rightSection,
      error,
      withAsterisk,
      'data-tour': dataTour,
      ...props
    },
    ref
  ) => {
    return (
      <TextInput
        data-tour={dataTour}
        ref={ref}
        labelProps={{
          ...labelProps,
        }}
        label={label}
        leftSection={icon}
        rightSection={rightSection}
        withAsterisk={withAsterisk}
        error={error}
        {...props}
      />
    );
  }
);
CustomTextInput.displayName = 'CustomTextInput';

export default CustomTextInput;
