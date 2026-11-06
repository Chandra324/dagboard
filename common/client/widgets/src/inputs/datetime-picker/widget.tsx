import { t } from '@microquant/model/core/i18n/locale';
import CustomDateTime from '@microquant/ui-kit/core/custom/CustomDateTime.tsx';

import type { DateTimeInputWidgetProps } from './config.ts';

export default function DateTimePickerWidget({
  label,
  outputs,
  disabled,
  required,
  onWidgetUpdate,
}: DateTimeInputWidgetProps) {
  const date = outputs[''];
  const onChange = (newDate: Date | null) => {
    onWidgetUpdate?.({ ...outputs, '': newDate || null });
  };

  return (
    <CustomDateTime
      label={label}
      value={date}
      onChange={onChange}
      disabled={disabled}
      required={required}
      error={
        required && date === null ? t('This field is required') : undefined
      }
    />
  );
}
