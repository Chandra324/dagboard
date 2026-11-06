// The AI operations, instructions and widget catalogue in ai/, typed for TypeScript engines
// such as single-user's own-key engine. They're plain JSON, so Go and Python engines read the same
// files directly, in the order ai/index.json lists them. A feature, such as importing code,
// reviewing it before it's trusted or creating the user's own widgets, adds its own
// operations and sections, which only the engines that serve it offer. An MCP endpoint offers the
// chat one more operation, read_instructions, which it answers itself.
import codeAnalysis from '../ai/code-analysis.json' with { type: 'json' };
import projectAnalysis from '../ai/project-analysis.json' with { type: 'json' };
import index from '../ai/index.json' with { type: 'json' };
import apps from '../ai/instructions/apps.json' with { type: 'json' };
import bricks from '../ai/instructions/bricks.json' with { type: 'json' };
import dagboards from '../ai/instructions/dagboards.json' with { type: 'json' };
import importClient from '../ai/instructions/import-client.json' with { type: 'json' };
import importNotebook from '../ai/instructions/import-notebook.json' with { type: 'json' };
import importProject from '../ai/instructions/import-project.json' with { type: 'json' };
import importPython from '../ai/instructions/import-python.json' with { type: 'json' };
import importSpreadsheet from '../ai/instructions/import-spreadsheet.json' with { type: 'json' };
import importing from '../ai/instructions/import.json' with { type: 'json' };
import layout from '../ai/instructions/layout.json' with { type: 'json' };
import linkBricks from '../ai/instructions/link-bricks.json' with { type: 'json' };
import usingOperations from '../ai/instructions/operations.json' with { type: 'json' };
import reviewing from '../ai/instructions/review.json' with { type: 'json' };
import writingWidgets from '../ai/instructions/widgets.json' with { type: 'json' };
import analyzeCode from '../ai/operations/analyze_code.json' with { type: 'json' };
import analyzeProject from '../ai/operations/analyze_project.json' with { type: 'json' };
import analyzeSheet from '../ai/operations/analyze_sheet.json' with { type: 'json' };
import callFunction from '../ai/operations/call_function.json' with { type: 'json' };
import computeDag from '../ai/operations/compute_dag.json' with { type: 'json' };
import createFunction from '../ai/operations/create_function.json' with { type: 'json' };
import createWidget from '../ai/operations/create_widget.json' with { type: 'json' };
import getDagboard from '../ai/operations/get_dagboard.json' with { type: 'json' };
import getFunction from '../ai/operations/get_function.json' with { type: 'json' };
import getWidget from '../ai/operations/get_widget.json' with { type: 'json' };
import importBundle from '../ai/operations/import_bundle.json' with { type: 'json' };
import listDagboards from '../ai/operations/list_dagboards.json' with { type: 'json' };
import listFunctions from '../ai/operations/list_functions.json' with { type: 'json' };
import listRuntimeEnvironments from '../ai/operations/list_runtime_environments.json' with { type: 'json' };
import probeUrl from '../ai/operations/probe_url.json' with { type: 'json' };
import readCode from '../ai/operations/read_code.json' with { type: 'json' };
import readInstructions from '../ai/operations/read_instructions.json' with { type: 'json' };
import readSheet from '../ai/operations/read_sheet.json' with { type: 'json' };
import saveDagboard from '../ai/operations/save_dagboard.json' with { type: 'json' };
import startImport from '../ai/operations/start_import.json' with { type: 'json' };
import submitReview from '../ai/operations/submit_review.json' with { type: 'json' };
import validateDagboard from '../ai/operations/validate_dagboard.json' with { type: 'json' };
import validateFunctionSyntax from '../ai/operations/validate_function_syntax.json' with { type: 'json' };
import validateWidget from '../ai/operations/validate_widget.json' with { type: 'json' };
import widgetCatalogOperation from '../ai/operations/widget_catalog.json' with { type: 'json' };
import probe from '../ai/probe-url.json' with { type: 'json' };
import sheetAnalysis from '../ai/sheet-analysis.json' with { type: 'json' };
import catalog from '../ai/widget-catalog.json' with { type: 'json' };
import type { ValueSchema } from './json-schema.ts';
import type { ManifestSlot, ManifestWidget, WidgetManifest } from './widgets.ts';

/** A JSON Schema object. */
export type JsonSchema = { [keyword: string]: unknown };

/** The operations' names, in the order of ai/index.json. */
export const operationNames = [
  'list_runtime_environments',
  'create_function',
  'list_functions',
  'validate_function_syntax',
  'list_dagboards',
  'get_dagboard',
  'validate_dagboard',
  'save_dagboard',
  'get_function',
  'call_function',
  'probe_url',
  'compute_dag',
  'widget_catalog',
] as const;

export type OperationName = (typeof operationNames)[number];

/** The chat's operations that only an MCP endpoint offers, and answers itself, in the order of ai/index.json. */
export const mcpOperationNames = ['read_instructions'] as const;

export type McpOperationName = (typeof mcpOperationNames)[number];

/** The import_code feature's operations' names, in the order of ai/index.json. */
export const importCodeOperationNames = ['analyze_code', 'read_code', 'analyze_project', 'analyze_sheet', 'read_sheet', 'import_bundle'] as const;

export type ImportCodeOperationName = (typeof importCodeOperationNames)[number];

/** The import_code feature's operations that an MCP app offers, in the order of ai/index.json. */
export const importCodeMcpOperationNames = ['start_import', 'analyze_code', 'read_code', 'analyze_project', 'analyze_sheet', 'read_sheet', 'import_bundle'] as const;

export type ImportCodeMcpOperationName = (typeof importCodeMcpOperationNames)[number];

/** The review_code feature's operations' names, in the order of ai/index.json. */
export const reviewCodeOperationNames = ['submit_review'] as const;

export type ReviewCodeOperationName = (typeof reviewCodeOperationNames)[number];

/** The create_widgets feature's operations' names, in the order of ai/index.json. */
export const createWidgetsOperationNames = ['create_widget', 'get_widget', 'validate_widget'] as const;

export type CreateWidgetsOperationName = (typeof createWidgetsOperationNames)[number];

/** One operation: what an engine offers the model as a tool, and what it runs for it. */
export interface Operation<Name extends string = OperationName> {
  name: Name;
  /** A short human-readable name, such as MCP's tool title. */
  title: string;
  /** For the model: what the operation does and when to use it. */
  description: string;
  /** True when it changes the user's work, so engines can ask the user to confirm it first. */
  writes: boolean;
  /** The gateway methods it calls, in order, as "<package>.<Service>/<Method>". */
  gatewayMethods: string[];
  /** For engine authors, not the model: how the arguments map to the gateway calls. */
  implementation: string;
  /** The arguments: an object schema that OpenAI's strict mode, Anthropic and MCP all accept. */
  inputSchema: JsonSchema;
  /** The result, an object. */
  outputSchema: JsonSchema;
}

/** One section of the authoring instructions. */
export interface InstructionSection {
  id: string;
  title: string;
  /** When to read it, such as an MCP prompt's or resource's description. */
  description: string;
  /** The section's Markdown, one line per item, without its title. */
  markdown: string[];
}

/** A widget's input or output slot. */
export interface WidgetSlot {
  name: string;
  type: string;
  container: string;
  /** The mq.type_system.DataType a widget node declares for the slot, as studio writes it. */
  dataType: JsonSchema;
  defaultValue?: unknown;
  fixtureValue?: unknown;
  /** The rules its value must meet, as a JSON Schema. */
  schema?: ValueSchema;
}

/** A widget setting, stored in Widget.jsonSettings under its name. */
export interface WidgetSetting {
  name: string;
  type: string;
  container: string;
  value?: unknown;
  options?: unknown[];
  /** The rules its value must meet, as a JSON Schema. */
  schema?: ValueSchema;
  info?: { description?: string; citations?: { sourceName: string; sourceUrl: string }[] };
  [key: string]: unknown;
}

/**
 * One widget of the generated catalogue, as its config in @microquant/widgets describes it: the
 * widget part of a widget.json (widgets.ts), with each slot's dataType.
 */
export interface Widget {
  kind: 'input' | 'visualization';
  subType: string;
  icon: string;
  inputs: WidgetSlot[];
  outputs: WidgetSlot[];
  settings: WidgetSetting[];
  /** A visualization widget's default size and place, in grid units. */
  layout?: { col: number; row: number; w: number; h: number };
  [key: string]: unknown;
}

/**
 * The entries named in order, from the files loaded by name.
 * @param names the names in order, from ai/index.json
 * @param files the loaded files
 * @param key the field that names an entry
 */
function inOrder<T>(names: readonly string[], files: unknown[], key: 'name' | 'id'): T[] {
  const byName = new Map(files.map((f) => [(f as Record<string, string>)[key], f as T]));
  return names.map((name) => {
    const file = byName.get(name);
    if (!file) throw new Error(`ai/index.json lists ${name}, which isn't loaded`);
    return file;
  });
}

// The schemas an operation's file names by `$ref`, read in its place so the two never drift
const schemaFiles: Record<string, JsonSchema> = {
  '../code-analysis.json': codeAnalysis, '../project-analysis.json': projectAnalysis, '../sheet-analysis.json': sheetAnalysis,
};

function withSchemas<T extends Operation<string>>(operation: T): T {
  const ref = operation.outputSchema.$ref;
  if (ref === undefined) return operation;
  const schema = schemaFiles[String(ref)];
  if (!schema) throw new Error(`ai/operations/${operation.name}.json refers to ${String(ref)}, which isn't loaded`);
  return { ...operation, outputSchema: schema };
}

/** Every operation, in order. */
export const operations: readonly Operation[] = inOrder<Operation>(
  index.operations,
  [
    listRuntimeEnvironments,
    createFunction,
    listFunctions,
    validateFunctionSyntax,
    listDagboards,
    getDagboard,
    validateDagboard,
    saveDagboard,
    getFunction,
    callFunction,
    probeUrl,
    computeDag,
    widgetCatalogOperation,
  ],
  'name',
);

/**
 * probe_url's probe: the brick that both engines run with ComputeCode on the url input, in
 * the runtime the model names, whose one output is the JSON that probe_url returns.
 */
export const probeUrlCode: string = `${probe.code.join('\n')}\n`;

/**
 * The chat's operations that only an MCP endpoint offers, which it answers itself from the build:
 * read_instructions, since a client's model reads no prompt or resource by itself.
 */
export const mcpOperations: readonly Operation<McpOperationName>[] = inOrder<Operation<McpOperationName>>(index.mcp.operations, [readInstructions], 'name');

/** The operation with this name, or undefined. */
export function getOperation(name: string): Operation | undefined {
  return operations.find((op) => op.name === name);
}

/** Every instruction section, in order. */
export const instructionSections: readonly InstructionSection[] = inOrder<InstructionSection>(
  index.instructions,
  [usingOperations, bricks, linkBricks, dagboards, layout, apps],
  'id',
);

/** A subagent of a feature, which works on one kind of file with its own section. */
export interface Specialist {
  id: string;
  /** The file name extensions it takes, such as `.ipynb`. */
  extensions: string[];
  section: InstructionSection;
  /** The specialists it hands files to in turn, by id, as the project specialist hands a project's files on; empty for most. */
  specialists: readonly string[];
}

/**
 * What an MCP app offers of a feature, such as dagboard.ai's app in an AI client's frame,
 * which holds the feature's files, while the client's model coordinates it and does the
 * specialists' work itself.
 */
export interface McpFeature<Name extends string = string> {
  /** Its tools, besides the chat's operations. */
  operations: readonly Operation<Name>[];
  /** The sections that tell the client's model how it differs from the feature's own. */
  instructions: readonly InstructionSection[];
}

/**
 * A feature's own operations and sections, which an engine offers only where it serves the
 * feature, besides the operations and sections every chat gets.
 */
export interface Feature<Name extends string = string> {
  operations: readonly Operation<Name>[];
  /** The sections of the feature's coordinating agent. */
  instructions: readonly InstructionSection[];
  /** The specialists it hands files to, each with its section. */
  specialists: readonly Specialist[];
  /** What an MCP app offers of it; absent where none does. */
  mcp?: McpFeature;
}

const featureSections = [importing, importNotebook, importPython, importSpreadsheet, importProject, importClient, reviewing, writingWidgets];

const importCodeOperations = [startImport, analyzeCode, readCode, analyzeProject, analyzeSheet, readSheet, importBundle];

/**
 * Importing a notebook, a Python module or an Excel workbook as a dagboard for the user to review,
 * or a project as a zip, whose specialist hands its files to the notebook's and the
 * module's. An MCP app offers it too, starting with start_import, which hands
 * it the files.
 */
export const importCode: Feature<ImportCodeOperationName> & { mcp: McpFeature<ImportCodeMcpOperationName> } = {
  operations: inOrder<Operation<ImportCodeOperationName>>(index.features.import_code.operations, importCodeOperations, 'name').map(withSchemas),
  instructions: inOrder<InstructionSection>(index.features.import_code.instructions, featureSections, 'id'),
  specialists: index.features.import_code.specialists.map(({ id, instructions, extensions, specialists = [] }) => ({
    id,
    extensions,
    section: inOrder<InstructionSection>([instructions], featureSections, 'id')[0]!,
    specialists,
  })),
  mcp: {
    operations: inOrder<Operation<ImportCodeMcpOperationName>>(index.features.import_code.mcp.operations, importCodeOperations, 'name').map(withSchemas),
    instructions: inOrder<InstructionSection>(index.features.import_code.mcp.instructions, featureSections, 'id'),
  },
};

/**
 * Reviewing code from outside the workspace before the user trusts it, with the user's own key:
 * one model turn, whose answer is submit_review's arguments, shown beside the static
 * findings that bridge_core.scan gives (code-scan.json).
 */
export const reviewCode: Feature<ReviewCodeOperationName> = {
  operations: inOrder<Operation<ReviewCodeOperationName>>(index.features.review_code.operations, [submitReview], 'name'),
  instructions: inOrder<InstructionSection>(index.features.review_code.instructions, featureSections, 'id'),
  specialists: [],
};

const createWidgetsOperations = [createWidget, getWidget, validateWidget];

/**
 * Creating the user's own Input and Viz Bricks, widget packages whose code the model writes:
 * operations and a section that an engine adds to its chat where it installs widget
 * packages, the single-user one for now. An MCP app offers its operations too,
 * and read_instructions gives its section.
 */
export const createWidgets: Feature<CreateWidgetsOperationName> & { mcp: McpFeature<CreateWidgetsOperationName> } = {
  operations: inOrder<Operation<CreateWidgetsOperationName>>(index.features.create_widgets.operations, createWidgetsOperations, 'name'),
  instructions: inOrder<InstructionSection>(index.features.create_widgets.instructions, featureSections, 'id'),
  specialists: [],
  mcp: {
    operations: inOrder<Operation<CreateWidgetsOperationName>>(index.features.create_widgets.mcp.operations, createWidgetsOperations, 'name'),
    instructions: inOrder<InstructionSection>(index.features.create_widgets.mcp.instructions, featureSections, 'id'),
  },
};

/** The features, by name, as ai/index.json lists them. */
export const features = { import_code: importCode, review_code: reviewCode, create_widgets: createWidgets } as const;

/** The tool with which a feature's coordinating agent hands a file to a specialist. */
export const SPECIALIST_TOOL = 'ask_specialist';

/**
 * The tool with which the feature's coordinating agent hands a file to one of its specialists: a
 * subagent with its own context, its section, the operations that don't write and create_function,
 * whose answer is the tool's result. Each engine that serves the feature runs it.
 * @param from the specialist that hands files on in turn, to its own specialists; the coordinator when left out
 */
export function specialistTool(feature: Feature, from?: Specialist): { name: string; description: string; inputSchema: JsonSchema } {
  const specialists = from === undefined ? feature.specialists : feature.specialists.filter(({ id }) => from.specialists.includes(id));
  const kinds = specialists.map(({ id, extensions }) => `${id} for ${extensions.join(' and ')} files`).join(', ');
  return {
    name: SPECIALIST_TOOL,
    description:
      'Hand a file to the specialist for its kind, which analyses it, splits it into literal data, inputs, ' +
      'visualizations and core logic, writes and checks the bricks for its logic, and answers with what it did. ' +
      `The specialists are ${kinds}.`,
    inputSchema: {
      type: 'object',
      properties: {
        specialist: {
          type: 'string',
          description: "The specialist for the file's kind.",
          enum: specialists.map(({ id }) => id),
        },
        file: { type: 'string', description: "The file's name, exactly as the import names it, or a file of a project's zip as <zip>/<path>." },
        brief: {
          type: 'string',
          description: "What the specialist needs besides the file: the user's prompt, the data files with their sizes, and anything to redo.",
        },
      },
      required: ['specialist', 'file', 'brief'],
      additionalProperties: false,
    },
  };
}

/** A section as one Markdown document, under its title. */
export function sectionMarkdown(section: InstructionSection): string {
  return `# ${section.title}\n\n${section.markdown.join('\n')}\n`;
}

/**
 * The instructions as one Markdown document, such as a system prompt.
 * @param ids the sections to include, by id, a feature's among them; every section of every chat when left out
 */
export function instructionsMarkdown(ids?: readonly string[]): string {
  const known = [...instructionSections, ...featureSections];
  const sections = ids
    ? ids.map((id) => {
        const section = known.find((s) => s.id === id);
        if (!section) throw new Error(`no instruction section ${id}`);
        return section;
      })
    : instructionSections;
  return sections.map(sectionMarkdown).join('\n');
}

/** Every widget in the generated catalogue, sorted by subtype. */
export const widgetCatalog: readonly Widget[] = catalog.widgets as Widget[];

// A slot's scalar type, as mq.type_system names it
const SCALAR_TYPES: Record<string, string> = {
  str: 'STRING', bool: 'BOOL', int: 'INT', float: 'FLOAT', date: 'DATE', datetime: 'DATETIME', html: 'HTML', markdown: 'MARKDOWN',
  bytes: 'BYTES', unknown: 'UNKNOWN',
};

/**
 * The mq.type_system.DataType a widget node declares for a slot of this type and container, as
 * studio writes it (model's toDataType), which the catalogue gives each slot.
 */
export function slotDataType({ type, container }: Pick<ManifestSlot, 'type' | 'container'>): JsonSchema {
  const values = SCALAR_TYPES[type];
  if (values === undefined) throw new Error(`a slot can't have the type ${JSON.stringify(type)}`);
  switch (container) {
    case 'scalar':
      return { scalar: values };
    case 'series':
      return { series: { values, container: 'SERIES', index: [] } };
    case 'array':
      return { series: { values, container: 'LIST', index: [] } };
    case 'dataframe':
      return { dataframe: { arrays: [], colsIndex: [], rowsIndex: [] } };
    case 'multimap':
      return { multimap: { values, container: 'MULTIMAP' } };
    case 'scalarmap':
      return { multimap: { values, container: 'MAP' } };
    default:
      throw new Error(`a slot can't have the container ${JSON.stringify(container)}`);
  }
}

/**
 * An installed widget package's entry in the catalogue: its manifest's widget, with
 * each slot's dataType, as the built-in widgets' entries are, and the package it comes from, with
 * its description, and whether it's the workspace's own, which the model may change.
 */
export function installedWidgetEntry(manifest: WidgetManifest, own = false): Widget {
  const slots = (list: ManifestSlot[]) => list.map((slot) => ({ ...slot, dataType: slotDataType(slot) }));
  const widget: ManifestWidget = manifest.widget;
  const { name, version, license, repository, description } = manifest;
  return {
    ...widget,
    inputs: slots(widget.inputs),
    outputs: slots(widget.outputs),
    package: { name, version, license, repository, ...(description !== undefined && { description }), own },
  };
}

/**
 * The result of the widget_catalog operation.
 * @param subtypes the widgets to describe, or null for every widget
 * @param installed the entries of the widget packages the user or the org installed, which the
 *   catalogue gives beside the built-in widgets, from installedWidgetEntry
 * @throws on an unknown subtype, naming the valid ones so the model can correct itself
 */
export function describeWidgets(subtypes: readonly string[] | null, installed: readonly Widget[] = []): { widgets: Widget[] } {
  const all = [...widgetCatalog, ...installed].sort((a, b) => (a.subType < b.subType ? -1 : a.subType > b.subType ? 1 : 0));
  if (subtypes === null) return { widgets: all };
  const unknown = subtypes.filter((s) => !all.some((w) => w.subType === s));
  if (unknown.length > 0) {
    throw new Error(
      `unknown widget subtypes: ${unknown.map((s) => JSON.stringify(s)).join(', ')}. ` +
        `The widgets are: ${all.map((w) => w.subType).join(', ')}.`,
    );
  }
  return { widgets: all.filter((w) => subtypes.includes(w.subType)) };
}
