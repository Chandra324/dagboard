import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { COMMON_DEBOUNCE } from '@microquant/ui-kit/core/utils/constants.ts';
import { isEqual } from 'lodash-es';

import { RecordFields } from '../../shared/custom/RecordFields.tsx';
import {
  emptyRecord,
  parseFields,
  recordErrors,
  recordFields,
  recordTable,
  rowCount,
  rowRecord,
  type Field,
  type FieldValue,
  type FormRecord,
} from '../../shared/utils/record.ts';
import type { FormInputWidgetProps } from './config.ts';

/** A table's first row as a record of the fields, or nothing when it has no rows. */
function firstRow(fields: readonly Field[], table: TableType): FormRecord {
  if (rowCount(table) === 0) return {};
  const names = new Set(table.map(({ name }) => name));
  return Object.fromEntries(
    Object.entries(rowRecord(fields, table)).filter(([name]) => names.has(name))
  );
}

/**
 * A form that enters one record: its fields from its Fields setting and the columns of
 * the record connected to it, each with an input widget's control. It sends the record, a one-row
 * table, on Submit, or as it changes when it's Live and valid. It starts from its value, which a
 * dagboard's default values give, over the connected record; a record connected anew fills it.
 */
export default function FormWidget({
  label,
  inputs: { Record: connected },
  outputs,
  settings: {
    Fields: fieldsText,
    Live: live,
    Columns: columns,
    'Submit Label': submitLabel,
  },
  disabled,
  onWidgetUpdate,
}: FormInputWidgetProps) {
  const value = outputs[''];
  const parsed = useMemo(() => parseFields(fieldsText), [fieldsText]);
  const fields = useMemo(
    () => recordFields(parsed.fields, connected),
    [parsed.fields, connected]
  );
  // What the form starts from, and goes back to on Reset
  const start = (): FormRecord => ({
    ...emptyRecord(fields),
    ...firstRow(fields, connected),
    ...firstRow(fields, value),
  });
  const [initial, setInitial] = useState(start);
  const [draft, setDraft] = useState(initial);
  // The fields whose errors show: those changed, or every one once Submit is pressed
  const [touched, setTouched] = useState<ReadonlySet<string> | 'all'>(
    new Set()
  );
  // The record last sent, which coming back as the value isn't a change from elsewhere
  const sent = useRef<TableType | undefined>(undefined);

  const reset = (next: FormRecord) => {
    setInitial(next);
    setDraft(next);
    setTouched(new Set());
  };

  // A record connected anew fills the form
  const lastConnected = useRef(connected);
  useEffect(() => {
    if (!isEqual(lastConnected.current, connected)) {
      lastConnected.current = connected;
      reset({ ...emptyRecord(fields), ...firstRow(fields, connected) });
    }
  }, [connected]);

  // So does a value from elsewhere, such as the dagboard's default values when it's reset
  const lastValue = useRef(value);
  useEffect(() => {
    if (!isEqual(lastValue.current, value)) {
      lastValue.current = value;
      if (!isEqual(sent.current, value)) {
        reset(start());
      }
    }
  }, [value]);

  const errors = recordErrors(fields, draft);
  const valid = Object.keys(errors).length === 0;
  const shownErrors =
    touched === 'all'
      ? errors
      : Object.fromEntries(
          Object.entries(errors).filter(([name]) => touched.has(name))
        );

  const send = (record: FormRecord) => {
    const table = recordTable(fields, record);
    if (!isEqual(table, value)) {
      sent.current = table;
      onWidgetUpdate({ ...outputs, '': table });
    }
  };
  const sendLive = useDebouncedCallback((record: FormRecord) => {
    if (Object.keys(recordErrors(fields, record)).length === 0) {
      send(record);
    }
  }, COMMON_DEBOUNCE);

  const change = (name: string, fieldValue: FieldValue) => {
    const next = { ...draft, [name]: fieldValue };
    setDraft(next);
    setTouched((prev) => (prev === 'all' ? prev : new Set(prev).add(name)));
    if (live) sendLive(next);
  };

  const submit = () => {
    setTouched('all');
    if (valid) send(draft);
  };

  const undo = () => {
    setDraft(initial);
    setTouched(new Set());
    if (live) sendLive(initial);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      data-tour={`form-widget-${label}`}
    >
      <Stack gap="sm">
        {label.trim() !== '' && <Text fw={500}>{label}</Text>}
        {parsed.error && (
          <Alert color="red" variant="light" p="xs">
            {parsed.error}
          </Alert>
        )}
        {fields.length === 0 && !parsed.error ? (
          <Text size="sm" c="dimmed">
            {t(
              'No fields yet: list them in the Fields setting, or connect a one-row table to the Record input.'
            )}
          </Text>
        ) : (
          <RecordFields
            fields={fields}
            record={draft}
            errors={shownErrors}
            onChange={change}
            disabled={disabled}
            columns={columns === '2' ? 2 : 1}
          />
        )}
        <Group justify="flex-end" gap="xs">
          <Button
            variant="default"
            size="xs"
            onClick={undo}
            disabled={disabled || isEqual(draft, initial)}
          >
            {t('Reset')}
          </Button>
          {!live && (
            <Button
              type="submit"
              size="xs"
              disabled={disabled || fields.length === 0}
            >
              {/* the setting's default, 'Submit', reads in the chosen language */}
              {submitLabel && submitLabel !== 'Submit'
                ? submitLabel
                : t('Submit')}
            </Button>
          )}
        </Group>
      </Stack>
    </form>
  );
}
