import { t } from '@microquant/model/core/i18n/locale';
import { localDay, utcDay } from '@microquant/model/core/utils/date-utils';
import CustomDateRange, {
  type DateRangeObj,
} from '@microquant/ui-kit/core/custom/CustomDateRange.tsx';

import type { DateRangeInputWidgetProps } from './config.ts';

export default function DateRangeWidget({
  label,
  outputs,
  disabled,
  required,
  onWidgetUpdate,
}: DateRangeInputWidgetProps) {
  const { from_date, to_date } = outputs;

  // The range picks days in the chosen time zone, and its outputs are dates, each day's start in
  // UTC, as the Date Picker's are, so a brick gets the same days in any time zone
  const onChange = (newDateRange: DateRangeObj) => {
    onWidgetUpdate?.({
      ...outputs,
      from_date: newDateRange.fromDate && utcDay(newDateRange.fromDate),
      to_date: newDateRange.toDate && utcDay(newDateRange.toDate),
    });
  };

  return (
    <CustomDateRange
      label={label}
      value={{
        fromDate: from_date && localDay(from_date),
        toDate: to_date && localDay(to_date),
      }}
      onChange={onChange}
      disabled={disabled}
      required={required}
      inputProps={{
        error:
          required && (from_date === null || to_date === null)
            ? t('This field is required')
            : undefined,
      }}
    />
  );
}
