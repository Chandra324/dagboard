// A column's header: its name, in an input that renames it, with its data type's icon
import { t } from '@microquant/model/core/i18n/locale';

import { cv } from '../../utils/constants.ts';
import CustomIcon from '../CustomIcon.tsx';
import CustomTextInput from '../CustomTextInput.tsx';
import { TABLE_DATA_TYPE_CONFIG } from './table-columns.ts';
import type { ColumnState } from './table-types.ts';

interface ColumnHeaderProps {
  column: ColumnState;
  /** The column's place in the table, from 1 */
  number: number;
  /** The name shown, which is a draft of a new one while it's being edited */
  value: string;
  showIcon: boolean;
  /** Shows the name in the primary color */
  primary: boolean;
  onFocus: () => void;
  onChange: (value: string) => void;
  onBlur: () => void;
}

export function ColumnHeader({
  column,
  number,
  value,
  showIcon,
  primary,
  onFocus,
  onChange,
  onBlur,
}: ColumnHeaderProps) {
  return (
    <CustomTextInput
      // Its name, as its value is the column's: where it is in the table
      aria-label={t('Name of column {number}', { number })}
      icon={
        showIcon ? (
          <CustomIcon
            icon={TABLE_DATA_TYPE_CONFIG[column.dataType]!.icon}
            size="xs"
            color={column.isIndex ? cv.primary : undefined}
          />
        ) : undefined
      }
      onFocusCapture={onFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      variant="unstyled"
      styles={{
        input: {
          color: primary ? 'customPrimary' : undefined,
          borderColor: 'transparent',
        },
      }}
    />
  );
}
