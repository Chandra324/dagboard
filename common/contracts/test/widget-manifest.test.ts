import { describe, expect, it } from 'vitest';
import { formatProblems, supportedKeywords } from '../src/json-schema.ts';
import {
  manifestProblems,
  type WidgetManifest,
  widgetManifestSchema,
  widgetProblems,
} from '../src/widgets.ts';

type Schema = { [keyword: string]: unknown };

/** The keywords a schema uses, by where each is, walking only the places that hold schemas. */
function keywordsOf(schema: unknown, path = '#'): [string, string][] {
  if (typeof schema !== 'object' || schema === null) return [];
  const s = schema as Schema;
  const found: [string, string][] = Object.keys(s).map((k) => [path, k]);
  const each = (sub: unknown, at: string) => found.push(...keywordsOf(sub, at));
  for (const key of ['$defs', 'properties']) {
    for (const [name, sub] of Object.entries((s[key] ?? {}) as Schema)) each(sub, `${path}/${key}/${name}`);
  }
  for (const key of ['allOf', 'anyOf', 'oneOf', 'prefixItems']) {
    ((s[key] ?? []) as unknown[]).forEach((sub, i) => each(sub, `${path}/${key}/${i}`));
  }
  for (const key of ['items', 'additionalProperties', 'not', 'if', 'then', 'else']) {
    each(s[key], `${path}/${key}`);
  }
  return found;
}

const manifest = (): WidgetManifest => ({
  manifestVersion: 1,
  name: '@acme/candlestick',
  version: '1.2.0-beta.1',
  license: 'MIT',
  repository: 'https://github.com/acme/candlestick',
  script: 'dist/widget.js',
  stylesheet: 'dist/widget.css',
  widget: {
    kind: 'visualization',
    subType: 'Candlestick',
    icon: 'tabler:chart-candle',
    inputs: [{ name: '', type: 'float', container: 'series' }],
    outputs: [{ name: 'Selected Range', type: 'datetime', container: 'array' }],
    settings: [
      { name: 'Config', type: 'json', container: 'scalar', value: '{}' },
      { name: 'CSS', type: 'css', container: 'scalar', value: '' },
      {
        name: 'Label Format',
        type: 'str',
        container: 'scalar',
        value: '{y}',
        schema: { type: 'string', pattern: '\\{.*y.*\\}', errorMessage: 'Must contain {y}' },
        info: { description: 'How a point is labelled.' },
      },
      {
        name: 'Series',
        type: 'select',
        container: 'array',
        value: [],
        options: [{ value: 'open', label: 'Open' }],
        section: 'Data',
      },
      { name: 'Colors', type: 'str', container: 'scalarmap', value: [['up', 'green']], disableKeys: true },
    ],
    layout: { col: 0, row: 0, w: 4, h: 3 },
  },
});

/** The manifest with a change, as JSON, so a test can break it in any way. */
function changed(change: (m: Schema & { widget: Schema & { settings: Schema[] } }) => void): unknown {
  const m = JSON.parse(JSON.stringify(manifest()));
  change(m);
  return m;
}

const problems = (value: unknown) => formatProblems(manifestProblems(value));

describe("the widget.json schema", () => {
  it('is a draft 2020-12 schema that uses only the keywords the validator supports', () => {
    expect(widgetManifestSchema).toMatchObject({ $schema: 'https://json-schema.org/draft/2020-12/schema' });
    const unsupported = keywordsOf(widgetManifestSchema).filter(([, k]) => !supportedKeywords.includes(k));
    expect(unsupported).toEqual([]);
  });

  it("lets a widget's value schemas use every keyword the validator checks, and no other", () => {
    const valueSchema = (widgetManifestSchema as { $defs: { valueSchema: Schema } }).$defs.valueSchema;
    const describing = ['title', 'description', 'errorMessage'];
    const checked = supportedKeywords.filter(
      (k) =>
        !k.startsWith('$') && !['default', 'examples', 'deprecated', 'readOnly', 'writeOnly'].includes(k),
    );
    expect(Object.keys(valueSchema.properties as Schema).sort()).toEqual(
      [...new Set([...checked, ...describing])].sort(),
    );
  });

  it('takes a complete manifest', () => {
    expect(problems(manifest())).toEqual([]);
    const input = changed((m) => {
      m.widget.kind = 'input';
      delete m.widget.layout;
    });
    expect(problems(input)).toEqual([]);
  });

  it('needs the package, its version, licence and repository', () => {
    expect(problems(changed((m) => delete m.license))).toEqual(['/: Must have the property "license"']);
    expect(problems(changed((m) => (m.version = '1.2')))).toEqual([
      expect.stringMatching(/^\/version: Must match the pattern/),
    ]);
    expect(problems(changed((m) => (m.name = 'Candlestick')))).toEqual([
      expect.stringMatching(/^\/name: Must match the pattern/),
    ]);
    expect(problems(changed((m) => (m.repository = 'http://example.com')))).toEqual([
      expect.stringMatching(/^\/repository: Must match the pattern/),
    ]);
    expect(problems(changed((m) => (m.manifestVersion = 2)))).toEqual(['/manifestVersion: Must be 1']);
  });

  it('takes a description of the package, as npm does', () => {
    expect(problems(changed((m) => (m.description = 'Prices as candles.')))).toEqual([]);
    expect(problems(changed((m) => (m.description = 3)))).toEqual(['/description: Must be a string']);
  });

  it('needs a script, and takes a stylesheet, each a file in the package', () => {
    expect(problems(changed((m) => delete m.script))).toEqual(['/: Must have the property "script"']);
    expect(problems(changed((m) => delete m.stylesheet))).toEqual([]);
    expect(problems(changed((m) => (m.script = 'widget.mjs')))).toEqual([
      expect.stringMatching(/^\/script: Must match the pattern/),
    ]);
    for (const path of ['../widget.js', 'dist/../../widget.js', '/widget.js', 'https://example.com/widget.js', '.hidden.js', 'a//b.js']) {
      expect(problems(changed((m) => (m.script = path))), path).toEqual([expect.stringMatching(/^\/script: Must match the pattern/)]);
    }
    expect(problems(changed((m) => (m.stylesheet = 'widget.js')))).toEqual([
      expect.stringMatching(/^\/stylesheet: Must match the pattern/),
    ]);
  });

  it('knows each field, so an unknown one is an error', () => {
    expect(problems(changed((m) => (m.main = 'widget.js')))).toEqual(["/main: Isn't a known property"]);
    expect(problems(changed((m) => (m.widget.settings[0]!.isValid = 'x')))).toEqual([
      "/widget/settings/0/isValid: Isn't a known property",
    ]);
  });

  it('needs a kind, and a layout for a visualization only', () => {
    expect(problems(changed((m) => (m.widget.kind = 'chart')))).toEqual([
      '/widget/kind: Must be one of "input", "visualization"',
      "/widget/layout: Isn't allowed",
    ]);
    expect(problems(changed((m) => delete m.widget.layout))).toEqual([
      '/widget: Must have the property "layout"',
    ]);
    expect(problems(changed((m) => (m.widget.kind = 'input')))).toEqual(["/widget/layout: Isn't allowed"]);
  });

  it("allows only the settings the form has an input for, and never a component", () => {
    expect(problems(changed((m) => (m.widget.settings[0]!.type = 'nonInput')))).toEqual([
      expect.stringMatching(/^\/widget\/settings\/0\/type: Must be one of "str", /),
    ]);
    expect(problems(changed((m) => (m.widget.settings[3]!.type = 'json')))).toEqual([
      expect.stringMatching(/^\/widget\/settings\/3\/type: Must be one of "str", "float", "select"/),
    ]);
    expect(problems(changed((m) => (m.widget.settings[0]!.component = 'Editor')))).toEqual([
      "/widget/settings/0/component: Isn't a known property",
    ]);
  });

  it("checks a setting's value schema", () => {
    const schema = (s: unknown) => changed((m) => (m.widget.settings[2]!.schema = s));
    expect(problems(schema({ type: 'text' }))).toEqual([
      '/widget/settings/2/schema/type: Must match one of the schemas in anyOf',
    ]);
    expect(problems(schema({ pattern: '(' }))).toEqual([
      '/widget/settings/2/schema/pattern: Must be a regular expression',
    ]);
    expect(problems(schema({ format: 'email' }))).toEqual([
      '/widget/settings/2/schema/format: Must be one of "regex"',
    ]);
    expect(problems(schema({ $ref: '#/$defs/slot' }))).toEqual([
      "/widget/settings/2/schema/$ref: Isn't a known property",
    ]);
    expect(problems(schema({ items: { anyOf: [{ minimum: 1 }, true] } }))).toEqual([]);
  });

  it('checks slots', () => {
    expect(problems(changed((m) => ((m.widget.inputs as Schema[])[0]!.type = 'json')))).toEqual([
      expect.stringMatching(/^\/widget\/inputs\/0\/type: Must be one of "str"/),
    ]);
    expect(problems(changed((m) => ((m.widget.outputs as Schema[])[0]!.container = 'list')))).toEqual([
      expect.stringMatching(/^\/widget\/outputs\/0\/container: Must be one of "scalar"/),
    ]);
  });

  it('checks a widget on its own, as a default widget config is', () => {
    expect(widgetProblems(manifest().widget)).toEqual([]);
    expect(formatProblems(widgetProblems({ ...manifest().widget, subType: '' }))).toEqual([
      '/subType: Must be at least 1 character',
    ]);
  });
});
