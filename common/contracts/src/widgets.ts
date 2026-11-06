// The manifest of a widget package, widget.json: its JSON Schema in widgets/, typed, and
// checked with the validator in json-schema.ts. Its widget part is a widget's config as data, the
// form the default widgets' configs in @microquant/widgets have too, and the widget's entry in the
// AI's widget catalogue. It names the package's script and stylesheet, which the widget's sandboxed
// frame runs (@microquant/widget-sdk).
import manifestSchema from '../widgets/widget.schema.json' with { type: 'json' };
import { type JsonSchema, schemaProblems, type SchemaProblem, type ValueSchema } from './json-schema.ts';

/** The schema of widget.json, as draft 2020-12 JSON Schema. */
export const widgetManifestSchema: JsonSchema = manifestSchema;

/** The manifest version this app reads. */
export const MANIFEST_VERSION = 1;

/** What the form's info popover says about a setting or slot. */
export interface ManifestInfo {
  title?: string;
  subtitle?: string;
  icon?: string;
  description?: string;
  codeExample?: string;
  citations?: { sourceName: string; sourceUrl: string; sourceIcon?: string }[];
}

/** An input or output slot of a widget. */
export interface ManifestSlot {
  name: string;
  label?: string;
  type: string;
  container: string;
  defaultValue?: unknown;
  fixtureValue?: unknown;
  schema?: ValueSchema;
  info?: ManifestInfo;
}

/** A widget setting, stored in a widget node's jsonSettings under its name. */
export interface ManifestSetting {
  name: string;
  label?: string;
  /** With container, the settings form's input for it. */
  type: string;
  container: string;
  value?: unknown;
  defaultValue?: unknown;
  schema?: ValueSchema;
  info?: ManifestInfo;
  [key: string]: unknown;
}

/** A widget, as a manifest and a default widget's config describe it. */
export interface ManifestWidget {
  kind: 'input' | 'visualization';
  subType: string;
  icon: string;
  inputs: ManifestSlot[];
  outputs: ManifestSlot[];
  settings: ManifestSetting[];
  /** A visualization's default size and place, in grid units. */
  layout?: { col: number; row: number; w: number; h: number; minW?: number; minH?: number };
}

/** A widget package's widget.json. */
export interface WidgetManifest {
  manifestVersion: typeof MANIFEST_VERSION;
  name: string;
  version: string;
  /** An SPDX licence expression. */
  license: string;
  /** The source repository's https URL. */
  repository: string;
  /** What the widget shows or takes, in a sentence or two, as npm's package.json describes a package. */
  description?: string;
  /** The widget's script, a file in the package: one classic script with no imports, which its frame runs. */
  script: string;
  /** The widget's stylesheet, a file in the package, if it has one. */
  stylesheet?: string;
  widget: ManifestWidget;
}

/**
 * A widget package as an app frames it: its manifest, and the text of the files it names, read
 * from a package the user installed.
 */
export interface WidgetPackage {
  manifest: WidgetManifest;
  /** The text of the manifest's `script`. */
  script: string;
  /** The text of the manifest's `stylesheet`, when it names one. */
  stylesheet?: string;
}

/** The schema of a manifest's widget part, with the definitions it refers to. */
const widgetSchema: JsonSchema = { $defs: manifestSchema.$defs, $ref: '#/$defs/widget' };

/**
 * Every way a value isn't a valid widget.json, empty when it is.
 * @param value the parsed widget.json
 */
export function manifestProblems(value: unknown): SchemaProblem[] {
  return schemaProblems(widgetManifestSchema, value);
}

/**
 * Every way a value isn't a valid widget, the widget part of a widget.json, empty when it is.
 * @param value the widget, such as a default widget's config
 */
export function widgetProblems(value: unknown): SchemaProblem[] {
  return schemaProblems(widgetSchema, value);
}
