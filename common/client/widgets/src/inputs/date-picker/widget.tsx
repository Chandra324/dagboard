import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useState } from 'react';
import { localDay, utcDay } from '@microquant/model/core/utils/date-utils';
import CustomDate from '@microquant/ui-kit/core/custom/CustomDate.tsx';

import type { DatePickerInputWidgetProps } from './config.ts';

const DAY = 86_400_000;

export default function DatePickerWidget({
  label,
  outputs,
  settings: { 'Use Current Date': isUsingCurrentDate },
  disabled,
  required,
  onWidgetUpdate,
}: DatePickerInputWidgetProps) {
  // ** local vars ** //
  const date = outputs[''];
  // Today in the chosen time zone, as the picker carries a day: its start in UTC
  const today = utcDay(new Date()).getTime();
  const [, setDayChanged] = useState(0);

  // ** handlers ** //
  const onChange = (newDate: Date | null) => {
    onWidgetUpdate?.({ ...outputs, '': newDate });
  };

  // ** effects ** //
  useEffect(() => {
    if (isUsingCurrentDate && date?.getTime() !== today) {
      onWidgetUpdate?.({ ...outputs, '': new Date(today) });
    }
  }, [isUsingCurrentDate, date, today, onWidgetUpdate, outputs]);

  // With the current date, draws the picker again when the next day starts in the chosen time zone
  useEffect(() => {
    if (!isUsingCurrentDate) return;
    const tomorrow = localDay(new Date(today + DAY));
    const timer = setTimeout(
      () => setDayChanged((n) => n + 1),
      Math.max(tomorrow.getTime() - Date.now(), 1000)
    );
    return () => clearTimeout(timer);
  }, [isUsingCurrentDate, today]);

  return (
    <CustomDate
      label={label}
      value={date}
      onChange={onChange}
      disabled={disabled}
      required={required}
      readOnly={isUsingCurrentDate || false}
      error={
        required && date === null ? t('This field is required') : undefined
      }
    />
  );
}
