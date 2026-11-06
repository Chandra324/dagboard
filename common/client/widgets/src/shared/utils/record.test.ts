import { supportedKeywords } from '@microquant/contracts/json-schema';
import de from '@microquant/model/core/i18n/catalogs/de.json';
import es from '@microquant/model/core/i18n/catalogs/es.json';
import fr from '@microquant/model/core/i18n/catalogs/fr.json';
import italian from '@microquant/model/core/i18n/catalogs/it.json';
import pt from '@microquant/model/core/i18n/catalogs/pt.json';
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
} from '@microquant/model/core/i18n/locale';
import {
  fromWireTypesValue,
  toWireTypesValue,
} from '@microquant/model/core/utils/converters/wire-types-value-converter';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { afterEach, describe, expect, it } from 'vitest';

import {
  emptyRecord,
  FIELDS_SCHEMA,
  fieldError,
  formatFieldValue,
  parseFields,
  recordErrors,
  recordFields,
  recordTable,
  rowCount,
  rowRecord,
  tableRow,
  type Field,
  type FormRecord,
} from './record.ts';

// A field of each type, and a record of them
const FIELDS: Field[] = [
  { name: 'name', type: 'string' },
  { name: 'notes', type: 'textarea' },
  { name: 'amount', type: 'number' },
  { name: 'count', type: 'int' },
  { name: 'active', type: 'boolean' },
  { name: 'day', type: 'date' },
  { name: 'at', type: 'datetime' },
  { name: 'side', type: 'select', options: ['Buy', 'Sell'] },
  { name: 'tags', type: 'multiselect', options: ['a', 'b', 'c'] },
];
const RECORD: FormRecord = {
  name: 'Alice',
  notes: 'Line one\nline two',
  amount: 1234.5,
  count: 3,
  active: true,
  day: new Date('2025-03-14T00:00:00Z'),
  at: new Date('2025-03-14T15:09:26Z'),
  side: 'Sell',
  tags: ['a', 'c'],
};

/** A value as a dataframe slot sends it and the app reads it back: protojson, through JSON's text. */
function overTheWire(table: TableType): TableType {
  const json = JSON.parse(
    JSON.stringify(
      toWireTypesValue({
        name: '',
        type: 'unknown',
        container: 'dataframe',
        value: table,
      })
    )
  );
  return fromWireTypesValue(json, { dataframe: {} }).value as TableType;
}

describe('a Fields setting', () => {
  it('lists fields as JSON', () => {
    expect(
      parseFields(
        '[{"name": "amount", "type": "number", "required": true, "min": 0}, {"name": "note"}]'
      )
    ).toEqual({
      fields: [
        { name: 'amount', type: 'number', required: true, min: 0 },
        { name: 'note' },
      ],
    });
    expect(parseFields('')).toEqual({ fields: [] });
    expect(parseFields('[]')).toEqual({ fields: [] });
  });

  it('takes a JSON Schema of an object, its properties as the fields', () => {
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string', title: 'Name', minLength: 2, pattern: '^[A-Z]' },
        age: { type: 'integer', minimum: 0, maximum: 120 },
        rate: { type: 'number', description: 'As a fraction' },
        member: { type: 'boolean' },
        born: { type: 'string', format: 'date' },
        seen: { type: 'string', format: 'date-time' },
        side: { type: 'string', enum: ['Buy', 'Sell'] },
        tags: { type: 'array', items: { enum: ['a', 'b'] }, maxItems: 2 },
      },
      required: ['name', 'side'],
    };
    expect(parseFields(JSON.stringify(schema))).toEqual({
      fields: [
        {
          name: 'name',
          type: 'string',
          label: 'Name',
          required: true,
          min: 2,
          pattern: '^[A-Z]',
        },
        { name: 'age', type: 'int', min: 0, max: 120 },
        { name: 'rate', type: 'number', help: 'As a fraction' },
        { name: 'member', type: 'boolean' },
        { name: 'born', type: 'date' },
        { name: 'seen', type: 'datetime' },
        { name: 'side', type: 'select', required: true, options: ['Buy', 'Sell'] },
        { name: 'tags', type: 'multiselect', options: ['a', 'b'], max: 2 },
      ],
    });
  });

  it("says why it isn't valid", () => {
    expect(parseFields('[{"name": ').error).toBe('Fields must be JSON');
    expect(parseFields('{"name": "x"}').error).toMatch(/^Fields: /);
    expect(parseFields('[{"name": "x", "type": "money"}]').error).toMatch(
      /^Fields at \/0\/type: /
    );
    expect(parseFields('[{"name": "x", "colour": "red"}]').error).toBe(
      "Fields at /0/colour: Isn't a known property"
    );
    expect(parseFields('[{"name": "x", "pattern": "("}]').error).toMatch(
      /^Fields at \/0\/pattern: /
    );
    expect(parseFields('[{"name": "x"}, {"name": "x"}]').error).toBe(
      'Fields name x twice'
    );
  });

  it('has a schema of the keywords the validator supports', () => {
    const keywords = new Set<string>();
    const walk = (value: unknown) => {
      if (value === null || typeof value !== 'object') return;
      if (Array.isArray(value)) return value.forEach(walk);
      for (const [key, child] of Object.entries(value)) {
        keywords.add(key);
        if (key !== 'properties') walk(child);
        else Object.values(child as object).forEach(walk);
      }
    };
    walk(FIELDS_SCHEMA);
    for (const keyword of keywords) {
      expect(supportedKeywords, keyword).toContain(keyword);
    }
  });
});

describe("a record's fields", () => {
  const TABLE: TableType = [
    { name: 'amount', type: 'float', values: [1.5, 2.5] },
    { name: 'symbol', type: 'str', isIndex: true, values: ['AAA', 'BBB'] },
    { name: 'day', type: 'date', values: [new Date('2025-01-02T00:00:00Z'), null] },
    {
      name: 'at',
      type: 'date',
      values: [new Date('2025-01-02T00:00:00Z'), new Date('2025-01-02T10:30:00Z')],
    },
    { name: 'open', type: 'bool', values: [true, false] },
    { name: 'count', type: 'int', values: [1, 2] },
  ];

  it("are the listed fields, typed by the table's columns, then its other columns, index first", () => {
    expect(
      recordFields([{ name: 'count', label: 'Count' }, { name: 'extra' }], TABLE)
    ).toEqual([
      { name: 'count', label: 'Count', type: 'int' },
      { name: 'extra', type: 'string' },
      { name: 'symbol', type: 'string', index: true },
      { name: 'amount', type: 'number' },
      { name: 'day', type: 'date' },
      { name: 'at', type: 'datetime' },
      { name: 'open', type: 'boolean' },
    ]);
    expect(recordFields([{ name: 'count', type: 'number' }], TABLE)[0]).toEqual({
      name: 'count',
      type: 'number',
    });
    expect(recordFields([], null)).toEqual([]);
  });

  it("come with each row's values", () => {
    const fields = recordFields([], TABLE);
    expect(rowCount(TABLE)).toBe(2);
    expect(rowCount([])).toBe(0);
    expect(rowRecord(fields, TABLE, 1)).toEqual({
      symbol: 'BBB',
      amount: 2.5,
      day: null,
      at: new Date('2025-01-02T10:30:00Z'),
      open: false,
      count: 2,
    });
    expect(tableRow(TABLE, 1)).toEqual([
      { name: 'amount', type: 'float', values: [2.5] },
      { name: 'symbol', type: 'str', isIndex: true, values: ['BBB'] },
      { name: 'day', type: 'date', values: [null] },
      { name: 'at', type: 'date', values: [new Date('2025-01-02T10:30:00Z')] },
      { name: 'open', type: 'bool', values: [false] },
      { name: 'count', type: 'int', values: [2] },
    ]);
  });
});

describe("a record's wire format", () => {
  it('is a one-row table with a column of each field, typed by the field', () => {
    expect(recordTable(FIELDS, RECORD)).toEqual([
      { name: 'name', type: 'str', values: ['Alice'] },
      { name: 'notes', type: 'str', values: ['Line one\nline two'] },
      { name: 'amount', type: 'float', values: [1234.5] },
      { name: 'count', type: 'int', values: [3] },
      { name: 'active', type: 'bool', values: [true] },
      { name: 'day', type: 'date', values: [new Date('2025-03-14T00:00:00Z')] },
      { name: 'at', type: 'datetime', values: [new Date('2025-03-14T15:09:26Z')] },
      { name: 'side', type: 'str', values: ['Sell'] },
      { name: 'tags', type: 'str', values: ['["a","c"]'] },
    ]);
  });

  it('keeps an index field in the index, and an empty value as a null', () => {
    const fields: Field[] = [
      { name: 'id', type: 'string', index: true },
      { name: 'amount', type: 'number' },
      { name: 'note', type: 'string' },
    ];
    expect(recordTable(fields, { id: 'x1', amount: NaN, note: '' })).toEqual([
      { name: 'id', type: 'str', isIndex: true, values: ['x1'] },
      { name: 'amount', type: 'float', values: [null] },
      { name: 'note', type: 'str', values: [null] },
    ]);
  });

  it('crosses the wire and back to the same record', () => {
    const table = overTheWire(recordTable(FIELDS, RECORD));
    expect(rowCount(table)).toBe(1);
    expect(rowRecord(FIELDS, table)).toEqual(RECORD);
    // and its fields from the table alone, with a multiselect's choices as their JSON text
    expect(recordFields([], table).map(({ name, type }) => [name, type])).toEqual([
      ['name', 'string'],
      ['notes', 'string'],
      ['amount', 'number'],
      ['count', 'int'],
      ['active', 'boolean'],
      ['day', 'date'],
      ['at', 'datetime'],
      ['side', 'string'],
      ['tags', 'string'],
    ]);
  });

  it('keeps a bytes column as its files', () => {
    const png = { typeRef: 'image/png', value: 'iVBORw==' };
    const table: TableType = [
      { name: 'name', type: 'str', values: ['Acme'] },
      { name: 'logo', type: 'bytes', values: [png] },
    ];
    const fields = recordFields([{ name: 'name' }], table);
    expect(fields.map(({ name, type }) => [name, type])).toEqual([
      ['name', 'string'],
      ['logo', 'file'],
    ]);
    const record = rowRecord(fields, table);
    expect(record.logo).toEqual(png);
    const sent = recordTable(fields, record);
    expect(sent.find(({ name }) => name === 'logo')).toEqual({
      name: 'logo',
      type: 'bytes',
      values: [png],
    });
    // a file of no data is empty, and a text in a file field isn't a file
    const logo = fields[1]!;
    expect(fieldError({ ...logo, required: true }, { typeRef: '', value: '' })).toBe(
      'This field is required'
    );
    expect(rowRecord(fields, [{ name: 'logo', type: 'str', values: ['x'] }]).logo).toBeNull();
  });

  it('crosses the wire with its index, and with empty values', () => {
    const fields: Field[] = [
      { name: 'id', type: 'string', index: true },
      ...FIELDS,
    ];
    const empty = emptyRecord(fields);
    expect(rowRecord(fields, overTheWire(recordTable(fields, empty)))).toEqual(
      empty
    );
    const back = overTheWire(recordTable(fields, { ...RECORD, id: 'r1' }));
    expect(back.find(({ name }) => name === 'id')).toEqual({
      name: 'id',
      type: 'str',
      isIndex: true,
      values: ['r1'],
    });
  });

  it('reads values from columns of other types', () => {
    const table: TableType = [
      { name: 'amount', type: 'str', values: ['12.5'] },
      { name: 'active', type: 'str', values: ['yes'] },
      { name: 'day', type: 'str', values: ['2025-03-14'] },
      { name: 'tags', type: 'str', values: ['a, b'] },
      { name: 'name', type: 'int', values: [7] },
    ];
    expect(
      rowRecord(
        [
          { name: 'amount', type: 'number' },
          { name: 'active', type: 'boolean' },
          { name: 'day', type: 'date' },
          { name: 'tags', type: 'multiselect' },
          { name: 'name', type: 'string' },
          { name: 'missing', type: 'int' },
        ],
        table
      )
    ).toEqual({
      amount: 12.5,
      active: true,
      day: new Date('2025-03-14T00:00:00Z'),
      tags: ['a', 'b'],
      name: '7',
      missing: null,
    });
  });
});

describe("a field's value", () => {
  const field = (extra: Partial<Field>): Field => ({
    name: 'x',
    type: 'string',
    ...extra,
  });

  it('is required, unless empty is allowed', () => {
    for (const type of ['string', 'number', 'date', 'select'] as const) {
      expect(fieldError(field({ type, required: true }), null), type).toBe(
        'This field is required'
      );
      expect(fieldError(field({ type }), null), type).toBeUndefined();
    }
    expect(fieldError(field({ required: true }), '  ')).toBe(
      'This field is required'
    );
    expect(
      fieldError(field({ type: 'multiselect', required: true }), [])
    ).toBe('This field is required');
    // a required yes or no must be yes, as a box that must be ticked
    expect(fieldError(field({ type: 'boolean', required: true }), false)).toBe(
      'This field is required'
    );
    expect(
      fieldError(field({ type: 'boolean', required: true }), true)
    ).toBeUndefined();
  });

  it('matches its pattern anywhere, unless anchored', () => {
    expect(fieldError(field({ pattern: '[0-9]' }), 'ab1')).toBeUndefined();
    expect(fieldError(field({ pattern: '^[0-9]+$' }), 'ab1')).toBe(
      'Must match ^[0-9]+$'
    );
    expect(fieldError(field({ pattern: '^\\p{Lu}' }), 'Été')).toBeUndefined();
  });

  it('enforces a pattern that is valid only without the u flag', () => {
    // \- outside a class is an error in u mode, but the Fields' check accepts it
    const { fields, error } = parseFields(
      JSON.stringify([{ name: 'phone', pattern: '^\\d{3}\\-\\d{4}$' }])
    );
    expect(error).toBeUndefined();
    const [phone] = recordFields(fields, null);
    expect(fieldError(phone!, '555-1234')).toBeUndefined();
    expect(fieldError(phone!, 'hello')).toBe('Must match ^\\d{3}\\-\\d{4}$');
  });

  it("doesn't accept every text when its pattern isn't a regular expression", () => {
    expect(fieldError(field({ pattern: '(' }), 'anything')).toBe(
      "The pattern ( isn't a regular expression"
    );
  });

  it('keeps within its limits', () => {
    expect(fieldError(field({ type: 'number', min: 0 }), -1)).toBe(
      'Must be at least 0'
    );
    expect(fieldError(field({ type: 'number', max: 10 }), 10)).toBeUndefined();
    expect(fieldError(field({ type: 'int' }), 1.5)).toBe(
      'Must be a whole number'
    );
    expect(fieldError(field({ min: 3 }), 'ab')).toBe(
      'Must be at least 3 characters'
    );
    expect(fieldError(field({ type: 'textarea', max: 3 }), 'abcd')).toBe(
      'Must be at most 3 characters'
    );
    expect(fieldError(field({ type: 'multiselect', max: 1 }), ['a', 'b'])).toBe(
      'Choose at most 1'
    );
  });

  it('says one character, and more characters', () => {
    expect(fieldError(field({ max: 1 }), 'ab')).toBe(
      'Must be at most 1 character'
    );
    expect(fieldError(field({ max: 2 }), 'abc')).toBe(
      'Must be at most 2 characters'
    );
    expect(fieldError(field({ min: 2 }), 'a')).toBe(
      'Must be at least 2 characters'
    );
  });

  describe("in the catalogs' languages", () => {
    const catalogs = { de, es, fr, it: italian, pt };
    for (const [language, catalog] of Object.entries(catalogs)) {
      addLanguage(language, async () => ({ catalog }));
    }
    afterEach(() => chooseLocale(ENGLISH));

    it.each([
      ['de', 'Darf höchstens 1 Zeichen lang sein', 'Muss mindestens 3 Zeichen lang sein'],
      ['es', 'Debe tener como máximo 1 carácter', 'Debe tener al menos 3 caracteres'],
      ['fr', 'Doit contenir au plus 1 caractère', 'Doit contenir au moins 3 caractères'],
      ['it', 'Deve contenere al massimo 1 carattere', 'Deve contenere almeno 3 caratteri'],
      ['pt', 'Deve ter no máximo 1 caractere', 'Deve ter pelo menos 3 caracteres'],
    ])('says one character, and more, in %s', async (language, one, more) => {
      await chooseLocale({ ...ENGLISH, language });
      expect(fieldError(field({ max: 1 }), 'ab')).toBe(one);
      expect(fieldError(field({ min: 3 }), 'ab')).toBe(more);
    });
  });

  it('gives each invalid field its error', () => {
    expect(
      recordErrors(
        [field({ name: 'a', required: true }), field({ name: 'b' })],
        { a: null, b: null }
      )
    ).toEqual({ a: 'This field is required' });
  });

  it('shows by its type, or its format', () => {
    const shown = (extra: Partial<Field>, value: FormRecord[string]) =>
      formatFieldValue(field(extra), value);
    expect(shown({ type: 'number' }, 1234.56789)).toBe('1,234.5679');
    expect(shown({ type: 'number', format: '$0,0.00' }, 1234.5)).toBe(
      '$1,234.50'
    );
    expect(shown({ type: 'int' }, 1234)).toBe('1,234');
    expect(shown({ type: 'boolean' }, true)).toBe('Yes');
    expect(shown({ type: 'boolean' }, false)).toBe('No');
    expect(shown({ type: 'date' }, RECORD.day!)).toBe('2025-03-14');
    expect(shown({ type: 'datetime' }, RECORD.at!)).toBe('2025-03-14 15:09:26');
    expect(shown({ type: 'date', format: 'MMM D, YYYY' }, RECORD.day!)).toBe(
      'Mar 14, 2025'
    );
    expect(shown({ type: 'multiselect' }, ['a', 'c'])).toBe('a, c');
    expect(shown({ type: 'file' }, { typeRef: 'image/png', value: 'iVBORw==' })).toBe(
      'PNG Image, 4 bytes'
    );
    expect(shown({ type: 'file' }, { typeRef: 'image/png', value: '' })).toBe('—');
    expect(shown({}, null)).toBe('—');
    expect(shown({ type: 'number' }, null)).toBe('—');
  });

  it('shows an empty boolean, such as a null cell of a bool column, as a dash, not as No', () => {
    const table: TableType = [
      { name: 'ok', type: 'bool', values: [true, null, false] },
    ];
    const [ok] = recordFields([], table);
    expect(
      [0, 1, 2].map((row) =>
        formatFieldValue(ok!, rowRecord([ok!], table, row).ok!)
      )
    ).toEqual(['Yes', '—', 'No']);
  });
});
