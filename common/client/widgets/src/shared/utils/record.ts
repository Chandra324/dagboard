import {
  schemaProblems,
  type ValueSchema,
} from '@microquant/contracts/json-schema';
import { t } from '@microquant/model/core/i18n/locale';
import { cellTimeText } from '@microquant/model/core/utils/date-utils';
import type {
  Any,
  AnyColumnType,
  ScalarType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { fileMimeType, fileSize } from '@microquant/ui-kit/core/utils/file-input-utils.ts';
import { formatBytes } from '@microquant/ui-kit/core/utils/format-bytes.ts';
import { getHumanReadableMimeType } from '@microquant/ui-kit/core/custom/CustomFileInput.tsx';

import { formatNumber } from './col-utils.ts';

// One record with named fields, as the Form enters it and the Card shows it. A record
// travels as a one-row table, a dataframe slot's value, which a brick takes as a pandas DataFrame:
// a column for each field, and the record's index columns, if it has any, as its index.

/** The types a Fields setting can give a field, each with its own control in a form. */
const FIELD_TYPES = [
  'string',
  'textarea',
  'number',
  'int',
  'boolean',
  'date',
  'datetime',
  'select',
  'multiselect',
] as const;

/**
 * The types a record's field can have: those a Fields setting names, and `file`, a bytes column's,
 * such as an image, which keeps its media type and data.
 */
export type FieldType = (typeof FIELD_TYPES)[number] | 'file';

/** A field of a record, as the Form's and the Card's Fields setting lists it. */
interface RecordField {
  name: string;
  /** What the form and the card call it: its name, by default. */
  label?: string;
  /** Its type: its column's in a connected table, or `string`, by default. */
  type?: FieldType;
  required?: boolean;
  /** A select's or a multiselect's choices. */
  options?: string[];
  /** The least and most a number may be, the shortest and longest a text, or the fewest and most choices. */
  min?: number;
  max?: number;
  /** A regular expression that a text must match, as JSON Schema's `pattern` does: anywhere in it, unless it's anchored. */
  pattern?: string;
  /** A line under its control. */
  help?: string;
  placeholder?: string;
  /** The section the form shows it in, under the section's name. */
  section?: string;
  /** How the card shows it: a Numeral.js format for a number, or a Moment.js format for a date. */
  format?: string;
}

/** A field with its type settled, and whether it's one of its table's index columns. */
export interface Field extends RecordField {
  type: FieldType;
  index?: boolean;
}

/** A field's value: a text, a number, a yes or no, a date, a multiselect's choices, or a file. Empty is null. */
export type FieldValue = string | number | boolean | Date | string[] | Any | null;

/** Whether a value is a file: its media type and its data, in base64, as a bytes column holds it. */
export function isFile(value: unknown): value is Any {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    typeof (value as Any).value === 'string'
  );
}

/** A record, its values by field name. */
export type FormRecord = Record<string, FieldValue>;

/** The rules of a Fields setting's list, which the Form and the Card check it against. */
export const FIELDS_SCHEMA: ValueSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      name: { type: 'string', minLength: 1 },
      label: { type: 'string' },
      type: { enum: FIELD_TYPES },
      required: { type: 'boolean' },
      options: { type: 'array', items: { type: 'string' } },
      min: { type: 'number' },
      max: { type: 'number' },
      pattern: { type: 'string', format: 'regex' },
      help: { type: 'string' },
      placeholder: { type: 'string' },
      section: { type: 'string' },
      format: { type: 'string' },
    },
    required: ['name'],
    additionalProperties: false,
  },
};

/** The types of a table's columns, by the type of the field they hold. */
const COLUMN_TYPES: Record<FieldType, ScalarType> = {
  string: 'str',
  textarea: 'str',
  select: 'str',
  // the choices as a JSON list, such as ["a", "b"], which json.loads reads
  multiselect: 'str',
  number: 'float',
  int: 'int',
  boolean: 'bool',
  date: 'date',
  datetime: 'datetime',
  file: 'bytes',
};

/** A JSON Schema property's field: its type, enum, format and limits, as JSON Schema says them. */
function schemaField(
  name: string,
  property: Record<string, unknown>,
  required: boolean
): RecordField {
  const { type, title, description, format, pattern } = property;
  const items = property.items as Record<string, unknown> | undefined;
  const choices = (values: unknown) =>
    Array.isArray(values) ? values.map(String) : undefined;
  const options = choices(property.enum) ?? choices(items?.enum);
  const fieldType: FieldType =
    type === 'array'
      ? 'multiselect'
      : options !== undefined
        ? 'select'
        : type === 'integer'
          ? 'int'
          : type === 'number'
            ? 'number'
            : type === 'boolean'
              ? 'boolean'
              : format === 'date'
                ? 'date'
                : format === 'date-time'
                  ? 'datetime'
                  : 'string';
  const number = (key: string) =>
    typeof property[key] === 'number' ? (property[key] as number) : undefined;
  const field: RecordField = { name, type: fieldType };
  if (typeof title === 'string') field.label = title;
  if (required) field.required = true;
  if (options !== undefined) field.options = options;
  const min = number('minimum') ?? number('minLength') ?? number('minItems');
  const max = number('maximum') ?? number('maxLength') ?? number('maxItems');
  if (min !== undefined) field.min = min;
  if (max !== undefined) field.max = max;
  if (typeof pattern === 'string') field.pattern = pattern;
  if (typeof description === 'string') field.help = description;
  return field;
}

/**
 * The fields a Fields setting lists: a JSON list of fields, or a JSON Schema of an object, whose
 * properties are the fields, in order.
 * @returns the fields, or why the setting isn't valid
 */
export function parseFields(text: string | null | undefined): {
  fields: RecordField[];
  error?: string;
} {
  if (text === null || text === undefined || text.trim() === '') {
    return { fields: [] };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { fields: [], error: t('Fields must be JSON') };
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'properties' in value
  ) {
    const schema = value as {
      properties: Record<string, Record<string, unknown>>;
      required?: unknown;
    };
    const required = new Set(
      Array.isArray(schema.required) ? schema.required : []
    );
    value = Object.entries(schema.properties ?? {}).map(([name, property]) =>
      schemaField(name, property ?? {}, required.has(name))
    );
  }
  const problems = schemaProblems(FIELDS_SCHEMA, value);
  if (problems.length > 0) {
    const { path, message } = problems[0]!;
    return {
      fields: [],
      error:
        path === ''
          ? t('Fields: {problem}', { problem: message })
          : t('Fields at {path}: {problem}', { path, problem: message }),
    };
  }
  const fields = value as RecordField[];
  const twice = fields.find(
    ({ name }, i) => fields.findIndex((field) => field.name === name) !== i
  );
  if (twice !== undefined) {
    return { fields: [], error: t('Fields name {name} twice', { name: twice.name }) };
  }
  return { fields };
}

/** Whether every date in a column is a whole day in UTC, so that it holds dates rather than times. */
function wholeDays(values: readonly unknown[]): boolean {
  return values.every(
    (value) =>
      !(value instanceof Date) ||
      (value.getUTCHours() === 0 &&
        value.getUTCMinutes() === 0 &&
        value.getUTCSeconds() === 0 &&
        value.getUTCMilliseconds() === 0)
  );
}

/** The field type of a column's values. A timestamp column holds dates when each is a whole day. */
function columnFieldType(column: AnyColumnType): FieldType {
  switch (column.type) {
    case 'int':
      return 'int';
    case 'float':
      return 'number';
    case 'bool':
      return 'boolean';
    case 'date':
    case 'datetime':
      return wholeDays(column.values) ? 'date' : 'datetime';
    case 'bytes':
      return 'file';
    default:
      return 'string';
  }
}

/**
 * A record's fields: those a Fields setting lists, in its order, each with its type from the
 * table's column of its name when it names none, then the table's other columns, its index first.
 */
export function recordFields(
  listed: readonly RecordField[],
  table: TableType | null | undefined
): Field[] {
  const columns = [...(table ?? [])].sort(
    (a, b) => Number(!!b.isIndex) - Number(!!a.isIndex)
  );
  const fields: Field[] = listed.map((field) => {
    const column = columns.find(({ name }) => name === field.name);
    return {
      ...field,
      type: field.type ?? (column ? columnFieldType(column) : 'string'),
      ...(column?.isIndex ? { index: true } : {}),
    };
  });
  for (const column of columns) {
    if (!fields.some(({ name }) => name === column.name)) {
      fields.push({
        name: column.name,
        type: columnFieldType(column),
        ...(column.isIndex ? { index: true } : {}),
      });
    }
  }
  return fields;
}

/** How many rows a table has: its longest column's. */
export function rowCount(table: TableType | null | undefined): number {
  return (table ?? []).reduce(
    (count, { values }) => Math.max(count, values.length),
    0
  );
}

/** A value as a field of its type holds it, from a column of the same type or another. */
export function fieldValue(field: Field, value: unknown): FieldValue {
  if (value === null || value === undefined) {
    return field.type === 'multiselect' ? [] : null;
  }
  switch (field.type) {
    case 'number':
    case 'int': {
      const number = typeof value === 'number' ? value : Number(value);
      return typeof value === 'boolean' || value === '' || Number.isNaN(number)
        ? null
        : number;
    }
    case 'boolean':
      return typeof value === 'string'
        ? ['true', 'yes', '1'].includes(value.toLowerCase())
        : Boolean(value);
    case 'date':
    case 'datetime': {
      const date =
        value instanceof Date ? value : new Date(value as string | number);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    case 'multiselect': {
      if (Array.isArray(value)) return value.map(String);
      const text = String(value).trim();
      if (text === '') return [];
      try {
        const list: unknown = JSON.parse(text);
        if (Array.isArray(list)) return list.map(String);
      } catch {
        // a list written as text, such as a, b
      }
      return text.split(',').map((choice) => choice.trim());
    }
    case 'file':
      return isFile(value) ? value : null;
    default:
      return value instanceof Date ? value.toISOString() : String(value);
  }
}

/** A table's row as a one-row table, with its columns' types and index. */
export function tableRow(table: TableType, row: number): TableType {
  return table.map(
    (column) =>
      ({ ...column, values: [column.values[row] ?? null] }) as AnyColumnType
  );
}

/** A table's row as a record of its fields. A field the table has no column for is empty. */
export function rowRecord(
  fields: readonly Field[],
  table: TableType | null | undefined,
  row = 0
): FormRecord {
  return Object.fromEntries(
    fields.map((field) => [
      field.name,
      fieldValue(
        field,
        table?.find(({ name }) => name === field.name)?.values[row]
      ),
    ])
  );
}

/** Each field's empty value: no text, number, date or choice, and false. */
export function emptyRecord(fields: readonly Field[]): FormRecord {
  return Object.fromEntries(
    fields.map((field) => [
      field.name,
      field.type === 'boolean'
        ? false
        : field.type === 'multiselect'
          ? []
          : null,
    ])
  );
}

/** A record as the one-row table that a dataframe slot carries, with a column of each field's type. */
export function recordTable(
  fields: readonly Field[],
  record: FormRecord
): TableType {
  return fields.map((field) => {
    const value = fieldValue(field, record[field.name]);
    const cell =
      field.type === 'multiselect'
        ? JSON.stringify(value ?? [])
        : value === '' || (typeof value === 'number' && !Number.isFinite(value))
          ? null
          : value;
    return {
      name: field.name,
      type: COLUMN_TYPES[field.type],
      ...(field.index ? { isIndex: true } : {}),
      values: [cell],
    } as AnyColumnType;
  });
}

/** Whether a value is empty: no text, number, date or choice. */
export function isEmpty(value: FieldValue | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '') ||
    (typeof value === 'number' && Number.isNaN(value)) ||
    (Array.isArray(value) && value.length === 0) ||
    (isFile(value) && value.value === '')
  );
}

/**
 * Why a field's value isn't valid: it's required and empty, a number out of its limits or not
 * whole, a text out of its lengths or not matching its pattern, or too few or many choices.
 * A boolean that's required must be true, as a checkbox that must be ticked.
 */
export function fieldError(
  field: Field,
  value: FieldValue | undefined
): string | undefined {
  if (field.type === 'boolean') {
    return field.required && value !== true
      ? t('This field is required')
      : undefined;
  }
  if (isEmpty(value)) {
    return field.required ? t('This field is required') : undefined;
  }
  const { min, max } = field;
  switch (field.type) {
    case 'number':
    case 'int': {
      const number = value as number;
      if (field.type === 'int' && !Number.isInteger(number)) {
        return t('Must be a whole number');
      }
      if (min !== undefined && number < min)
        return t('Must be at least {min}', { min });
      if (max !== undefined && number > max)
        return t('Must be at most {max}', { max });
      return undefined;
    }
    case 'multiselect': {
      const count = (value as string[]).length;
      if (min !== undefined && count < min) {
        return t('Choose at least {min}', { min });
      }
      if (max !== undefined && count > max)
        return t('Choose at most {max}', { max });
      return undefined;
    }
    case 'string':
    case 'textarea':
    case 'select': {
      const text = value as string;
      if (min !== undefined && text.length < min) {
        return t(
          'Must be at least {count, plural, one {# character} other {# characters}}',
          { count: min }
        );
      }
      if (max !== undefined && text.length > max) {
        return t(
          'Must be at most {count, plural, one {# character} other {# characters}}',
          { count: max }
        );
      }
      if (field.pattern !== undefined) {
        const pattern = compilePattern(field.pattern);
        if (pattern === null) {
          return t("The pattern {pattern} isn't a regular expression", {
            pattern: field.pattern,
          });
        }
        if (!pattern.test(text))
          return t('Must match {pattern}', { pattern: field.pattern });
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/**
 * A field's pattern as a regular expression: with the `u` flag, so that it reads \p{…} and whole
 * characters, or without flags when it isn't valid in `u` mode, as the Fields' check compiles it.
 * So a pattern the check accepts, such as ^\d{3}\-\d{4}$, is enforced.
 * @returns null when it isn't a regular expression at all
 */
function compilePattern(pattern: string): RegExp | null {
  for (const flags of ['u', '']) {
    try {
      return new RegExp(pattern, flags);
    } catch {
      // the next flags
    }
  }
  return null;
}

/** Each field's error, for the fields whose values aren't valid. */
export function recordErrors(
  fields: readonly Field[],
  record: FormRecord
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const error = fieldError(field, record[field.name]);
    if (error !== undefined) errors[field.name] = error;
  }
  return errors;
}

/** A field's label: its own, or its name. */
export function fieldLabel(field: RecordField): string {
  return field.label ?? field.name;
}

/**
 * A field's value as the card shows it, by its type and format. Empty shows as a dash, a boolean
 * too, so that a cell with no value isn't shown as No. A card that shows a datetime draws again
 * when the time zone changes (useLocaleChoice).
 */
export function formatFieldValue(field: Field, value: FieldValue): string {
  if (isEmpty(value)) {
    return '—';
  }
  switch (field.type) {
    case 'number':
      return formatNumber(value, field.format || '0,0.[0000]');
    case 'int':
      return formatNumber(value, field.format || '0,0');
    case 'boolean':
      return value ? t('Yes') : t('No');
    // As a table shows its columns: a datetime in the time zone chosen in Settings, or in
    // UTC where it's "Automatic"; a date, which is a day, in UTC
    case 'date':
      return cellTimeText(value as Date, field.format || 'YYYY-MM-DD', 'date');
    case 'datetime':
      return cellTimeText(
        value as Date,
        field.format || 'YYYY-MM-DD HH:mm:ss',
        'datetime'
      );
    case 'multiselect':
      return (value as string[]).join(', ');
    // what the file is and its size, as the file input shows it
    case 'file':
      return isFile(value)
        ? `${getHumanReadableMimeType(fileMimeType(value))}, ${formatBytes(fileSize(value))}`
        : '—';
    default:
      return String(value);
  }
}
