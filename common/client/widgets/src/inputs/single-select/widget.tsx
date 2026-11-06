import { t } from '@microquant/model/core/i18n/locale';
import CustomSelect from '@microquant/ui-kit/core/custom/CustomSelect.tsx';

import { addIfNotPresent } from '../../shared/utils/text-utils.ts';
import type { SelectInputWidgetProps } from './config.ts';

export default function SelectInputWidget({
  label,
  inputs,
  outputs,
  settings: { 'Allow Creation of New Selections': creatable },
  disabled,
  required,
  onWidgetUpdate,
}: SelectInputWidgetProps) {
  const textValue = outputs[''];
  const textValues = inputs.Selections;
  // A selection repeated in the input, such as a column's, is listed once
  const selections = addIfNotPresent([...new Set(textValues)], textValue);

  return (
    <CustomSelect
      label={label}
      value={textValue}
      data={selections.map((item) => ({ value: item, label: item }))}
      disabled={disabled}
      required={required}
      creatable={!!creatable}
      onChange={(val) => onWidgetUpdate?.({ ...outputs, '': val })}
      error={
        required && textValue === null ? t('This field is required') : undefined
      }
    />
  );
}
