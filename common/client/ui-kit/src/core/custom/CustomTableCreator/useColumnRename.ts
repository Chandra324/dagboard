// Renaming a column in its header: the header being edited holds a draft of its name, which
// becomes the column's name as the header loses focus.
import { t } from '@microquant/model/core/i18n/locale';
import { useCallback, useState } from 'react';

import { notifyWarning } from '../../utils/notification-utils.tsx';
import type { ColumnState, TableCreatorColumnOptions } from './table-types.ts';

interface ColumnRenameProps {
  columns: ColumnState[];
  readOnly: boolean;
  byColumn: Record<string, TableCreatorColumnOptions | undefined>;
  /** Whether a name another column has is refused */
  requireUniqueIndexes: boolean;
  onColumnsChange: (columns: ColumnState[]) => void;
}

export function useColumnRename({
  columns,
  readOnly,
  byColumn,
  requireUniqueIndexes,
  onColumnsChange,
}: ColumnRenameProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<string>('');

  const rename = useCallback(
    (headerId: string, newVal: string) => {
      if (readOnly) return;

      if (!byColumn[headerId]?.enableChangeColumnName) return;

      if (requireUniqueIndexes) {
        const colNames = columns
          .filter((col) => col.id !== headerId)
          .map((col) => col.name);

        if (colNames.includes(newVal)) {
          return notifyWarning(t('Index column names must be unique'));
        }
      }

      onColumnsChange(
        columns.map((col) => {
          if (col.id === headerId) {
            return { ...col, name: newVal };
          }
          return col;
        })
      );
    },
    [columns, byColumn, requireUniqueIndexes, onColumnsChange, readOnly]
  );

  return {
    /** The name the column's header shows: its draft while it's being edited */
    shownName: (col: ColumnState) => (editingId === col.id ? draft : col.name),
    /** Starts a draft of the column's name, as its header takes focus */
    start: (col: ColumnState) => {
      setDraft(col.name);
      setEditingId(col.id);
    },
    /** Types into the draft, where the column's name may change */
    type: (columnId: string, value: string) => {
      byColumn[columnId]?.enableChangeColumnName && setDraft(value);
    },
    /** Ends the draft, and renames the column to it */
    finish: (columnId: string) => {
      setEditingId(null);
      rename(columnId, draft);
    },
  };
}
