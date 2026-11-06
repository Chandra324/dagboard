// A cell of the table, as the input for its column's data type
import { t } from '@microquant/model/core/i18n/locale';
import { Switch } from '@mantine/core';

import CustomDate from '../CustomDate.tsx';
import CustomDateTime from '../CustomDateTime.tsx';
import CustomNumberInput from '../CustomNumberInput.tsx';
import CustomTextInput from '../CustomTextInput.tsx';
import type { ColumnState, TableCellValueType } from './table-types.ts';

/** An input with no border of its own, as the table's cell draws one */
const BORDERLESS = {
  input: {
    borderColor: 'transparent',
  },
};

/**
 * The text of a float cell that holds NaN or an infinity, which a number input can't show: a float
 * column holds them as numbers, or as the text protobuf JSON writes, 'NaN', 'Infinity' and
 * '-Infinity'. The cell shows it as its placeholder, as the table widgets show them
 */
function nonFiniteText(value: unknown): string | undefined {
  const number =
    typeof value === 'number'
      ? value
      : value === 'NaN' || value === 'Infinity' || value === '-Infinity'
        ? Number(value)
        : undefined;
  return number === undefined || Number.isFinite(number)
    ? undefined
    : String(number);
}

interface CellEditorProps {
  column: ColumnState;
  /** The cell's row, from 0 */
  rowIndex: number;
  value: TableCellValueType;
  readOnly: boolean;
  onEdit: (value: TableCellValueType) => void;
  /** Takes a number input's value: a number, or the text being typed */
  onEditNumber: (value: number | string) => void;
}

export function CellEditor({
  column,
  rowIndex,
  value,
  readOnly,
  onEdit,
  onEditNumber,
}: CellEditorProps) {
  // Its name, which a screen reader reads on reaching it: its column's and its row's
  const cellLabel = t('{column}, row {row}', {
    column: column.name,
    row: rowIndex + 1,
  });

  switch (column.dataType) {
    case 'str':
      return (
        <CustomTextInput
          aria-label={cellLabel}
          readOnly={readOnly}
          value={(value as string) || ''}
          onChange={(e) => {
            onEdit(e.target.value);
          }}
          variant="unstyled"
          styles={BORDERLESS}
          w="100%"
        />
      );
    case 'int':
      return (
        <CustomNumberInput
          aria-label={cellLabel}
          readOnly={readOnly}
          value={(value as number) ?? ''}
          onChange={onEditNumber}
          variant="unstyled"
          styles={BORDERLESS}
          allowDecimal={false}
          w="100%"
        />
      );
    case 'datetime':
      return (
        <CustomDateTime
          aria-label={cellLabel}
          readOnly={readOnly}
          value={(value as Date) || null}
          onChange={onEdit}
          placeholder=" "
          variant="unstyled"
          styles={BORDERLESS}
          enableRightSection={false}
        />
      );
    case 'date':
      return (
        <CustomDate
          aria-label={cellLabel}
          readOnly={readOnly}
          value={(value as Date) || null}
          onChange={onEdit}
          placeholder=" "
          variant="unstyled"
          styles={BORDERLESS}
          enableRightSection={false}
        />
      );
    case 'bool':
      return (
        <Switch
          aria-label={cellLabel}
          readOnly={readOnly}
          checked={value as boolean}
          onChange={(e) => {
            onEdit(e.target.checked);
          }}
        />
      );
    case 'float':
    default: {
      // NaN or an infinity shows as its text, and stays in the table until it's edited
      const special = nonFiniteText(value);
      return (
        <CustomNumberInput
          aria-label={cellLabel}
          readOnly={readOnly}
          value={special ? '' : ((value as number) ?? '')}
          placeholder={special}
          onChange={onEditNumber}
          variant="unstyled"
          styles={BORDERLESS}
          w="100%"
        />
      );
    }
  }
}
