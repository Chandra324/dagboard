import { describe, expect, it } from 'vitest';
import { appearanceMessages, catalogProblems, configMessages, messageArguments, sourceMessages } from './check-catalogs.ts';

describe('messageArguments', () => {
  it('names the placeholders, those in options too', () => {
    expect(messageArguments('{b} {a, plural, one {# {c}} other {{d}}}')).toEqual(['a', 'b', 'c', 'd']);
    expect(messageArguments('No placeholders')).toEqual([]);
  });

  it('refuses a type other than plural, selectordinal or select, since a value formats by its own', () => {
    expect(() => messageArguments('{n, number}')).toThrow(SyntaxError);
    expect(() => messageArguments('{n, plural, other {{d, date}}}')).toThrow(SyntaxError);
  });
});

describe('sourceMessages', () => {
  it("finds the literal messages passed to t, and refuses one built from values", () => {
    const source = [
      "const a = t('Open {name}', { name });",
      'const b = t("Don\\"t go");',
      "const c = t('It\\'s here');",
      'const d = t(`Two\nlines`);',
      'const e = t(`Hi ${name}`);',
      "const f = i18n.t('not ours'); format('nor this');",
    ].join('\n');
    expect(sourceMessages(source)).toEqual({
      messages: ['Open {name}', 'Don"t go', "It's here", 'Two\nlines'],
      errors: ['`Hi ${name}`: a message is literal text; its values go in its placeholders'],
    });
  });
});

describe('configMessages', () => {
  const config = `export default createWidgetConfig({
  name: 'Table',
  inputs: [{ name: 'Data', type: 'unknown', container: 'dataframe' }],
  settings: [
    {
      name: 'Selection Mode',
      options: [
        // { label: 'Cell', value: 'cell' },
        { label: 'Single Row', value: 'single-row' },
        { label: \`Number (\${FORMAT})\`, value: 'number' },
      ],
      info: {
        description: "The row's mode, such as {a}.",
        codeExample: '[1, 2]',
      },
    },
  ],
  outputs: [{ name: 'Selection', type: 'unknown', container: 'dataframe' }],
});`;

  it("is a built-in widget's settings' names, options' labels and descriptions, its braces quoted", () => {
    expect(configMessages(config)).toEqual(['Selection Mode', 'Single Row', "The row's mode, such as '{'a'}'."]);
  });

  it('is nothing for a config without settings', () => {
    expect(configMessages("export default { name: 'Text', inputs: [] };")).toEqual([]);
  });
});

describe('appearanceMessages', () => {
  it("collects each setting's label, section, group and options' labels, but an option that names itself", () => {
    const settings = [
      { name: 'primaryColor', label: 'Primary Color', section: 'Colors', template: {} },
      {
        name: 'fontFamily',
        label: 'Font',
        section: 'Fonts',
        group: 'Normal Text',
        options: [
          { label: 'Geist', value: 'Geist, sans-serif' },
          { label: 'System Default', value: '-apple-system, sans-serif' },
        ],
      },
      { name: 'tags', label: 'Tags {all}', options: [{ label: 'Hidden', value: 'hidden' }] },
    ];
    expect(appearanceMessages(settings)).toEqual(['Primary Color', 'Colors', 'Font', 'Fonts', 'Normal Text', 'System Default', "Tags '{'all'}'", 'Hidden']);
  });

  it('collects nothing from what is not a list of settings', () => {
    expect(appearanceMessages({ label: 'Primary Color' })).toEqual([]);
  });
});

describe('catalogProblems', () => {
  const messages = new Set(['Open {name}', '{n, plural, one {# brick} other {# bricks}}']);

  it('passes catalogs with every message and the same placeholders', () => {
    expect(catalogProblems(messages, {})).toEqual([]);
    expect(
      catalogProblems(messages, {
        it: { 'Open {name}': 'Apri {name}', '{n, plural, one {# brick} other {# bricks}}': '{n, plural, one {# brick} other {# brick}}' },
      })
    ).toEqual([]);
  });

  it('names what a catalog is missing, has extra, or gets wrong', () => {
    expect(
      catalogProblems(new Set([...messages, 'Bad {']), {
        it: { 'Open {name}': 'Apri {nome}', Gone: 'Via' },
        de: ['not', 'a', 'catalog'],
      })
    ).toEqual([
      'code: Not a valid message at 5: Bad {',
      'it: "Apri {nome}" has {nome}, but "Open {name}" has {name}',
      'it: no translation of "{n, plural, one {# brick} other {# bricks}}"',
      'it: no translation of "Bad {"',
      'it: "Gone" isn\'t in the code',
      'de: a catalog is an object of strings',
    ]);
  });
});
