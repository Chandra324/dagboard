import { CustomMultiSelect } from '@microquant/ui-kit/core/custom/CustomMultiSelect.tsx';

import type { MultiSelectInputWidgetProps } from './config.ts';

export default function MultiSelectWidget({
  label,
  inputs,
  outputs,
  settings: {
    'Allow Creation of New Selections': creatable,
    'Allow Non-Unique Selections': allowNonUnique,
  },
  disabled,
  required,
  onWidgetUpdate,
}: MultiSelectInputWidgetProps) {
  const textValues = inputs.Selections;
  const selectedValues = [...outputs['']];
  const selections = [
    ...textValues,
    ...selectedValues.filter((sv) => textValues.indexOf(sv) == -1),
  ];

  const onChange = (newValues: string[]) => {
    onWidgetUpdate?.({ ...outputs, '': newValues });
  };

  return (
    <CustomMultiSelect
      label={label}
      value={selectedValues}
      data={selections}
      disabled={disabled}
      required={required}
      onChange={onChange}
      creatable={creatable || false}
      allowNonUnique={allowNonUnique || false}
    />
  );
}
