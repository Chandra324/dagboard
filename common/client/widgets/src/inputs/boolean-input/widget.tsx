import { useId, type ChangeEvent } from 'react';
import { Input, Switch } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import type { SwitchInputWidgetProps } from './config.ts';

export default function SwitchInputWidget({
  label,
  outputs,
  disabled,
  required,
  onWidgetUpdate,
}: SwitchInputWidgetProps) {
  const checked = outputs[''];
  // the wrapper's label is for the switch's input, which gives the switch its name
  const id = useId();
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    onWidgetUpdate({ ...outputs, '': e.currentTarget.checked });
  };

  return (
    <Input.Wrapper id={id} label={label}>
      <Switch
        id={id}
        size="md"
        disabled={disabled}
        required={required}
        checked={checked || false}
        onChange={onChange}
        thumbIcon={
          checked ? (
            <CustomIcon
              icon="tabler:check"
              size="sm"
              style={{ color: 'gray' }}
            />
          ) : (
            <CustomIcon icon="tabler:x" size="sm" />
          )
        }
      />
    </Input.Wrapper>
  );
}
