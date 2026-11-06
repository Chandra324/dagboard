// dagboard.ai's MCP server: the server that each user runs on
// their own machine, over stdio or on 127.0.0.1 (main.ts), and adds to a
// local AI client such as Claude Desktop or Claude Code. It's also the one MCP endpoint microQuant
// hosts, api.dagboard.ai/mcp, a route group of the account service, the subscription service,
// which imports this module and checks each request's OAuth token first, so
// both serve the same tools, prompts and resources. It keeps
// no user data, no secrets and no state but what the client said it shows, and asks for no
// sign-in: every answer comes from the build. Its tools are
// the AI operations (@microquant/contracts/ai), each naming the app's UI resource, so a client that
// shows MCP apps shows the single-user app in a frame of the conversation, and the app runs the
// call on the workspace in the user's browser (singleuser/client/app, "In an AI client's frame").
// So a call's answer says only that it runs in the app, with the operation and a new id for the
// call, which the app reads (readAnswer), and where to open the app for a client that shows none.
// The model gets the outcome from the app. The resource is the page
// that loads the app's files from dagboard.ai, with the frame policy those files need. The
// instructions and the widget catalogue are prompts and resources, as for every microQuant MCP
// server (common/contracts/ai/README.md). The tools also import code:
// start_import hands the app the files, and its output gives the model the import's instructions.
// They make the user's own Input and Viz Bricks too, and read_instructions, which the server
// answers itself with no app, gives the model the sections it follows to write bricks and
// dagboards, since a client's model reads no prompt or resource by itself.
// With a relay (relay.ts) that the user's own app tab is connected to, each call the app
// runs goes to that tab instead, and its answer is the call's outcome there.
// ChatGPT's Apps SDK shows the same UI resource, from the same keys, and reads two of its own that
// MCP Apps has no key for: a tool's status lines, and what the resource is for
// its model (CHATGPT_TOOL_META, WIDGET_DESCRIPTION).
import { randomUUID } from 'node:crypto';
import { instructionSections, sectionMarkdown, widgetCatalog, type InstructionSection, type Operation } from '@microquant/contracts/ai';
import {
  APP_RESOURCE_MIME_TYPE, APP_RESOURCE_URI, appResourceHtml, clientInstructions, confirmedInApp, DATA_FILE_WRITES, ENDPOINT_OPERATIONS,
  READ_INSTRUCTIONS, readOnlyInApp, START_IMPORT, type EndpointAnswer,
} from '@microquant/contracts/mcp-app';

/** The MCP revisions it speaks, the latest first, which it answers with when asked for another. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;

export const SERVER_INFO = { name: 'dagboard-ai', title: 'dagboard.ai', version: '0.1.0' };

const INSTRUCTIONS_URI = 'microquant://instructions/';
const CATALOG_URI = 'microquant://widget-catalog';
// The operations that run bricks, which may reach hosts outside the app
const OPEN_WORLD = new Set(['call_function', 'probe_url', 'compute_dag']);
// The writes that may replace what's there: create_function never overwrites a brick, the
// import's data files replace any at their paths, and create_widget a widget it made before
const DESTRUCTIVE = new Set(['save_dagboard', ...DATA_FILE_WRITES, 'create_widget']);

// JSON-RPC's error codes, and MCP's for a resource it doesn't have
export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
export const METHOD_NOT_FOUND = -32601;
export const INVALID_PARAMS = -32602;
export const INTERNAL_ERROR = -32603;
export const RESOURCE_NOT_FOUND = -32002;

/** ChatGPT's status lines while it calls a tool that shows the app, and once it has, which a client that doesn't read them ignores. */
export const CHATGPT_TOOL_META = {
  'openai/toolInvocation/invoking': 'Opening dagboard.ai…',
  'openai/toolInvocation/invoked': 'Opened dagboard.ai',
} as const;

/** What the UI resource is, for ChatGPT's model (`openai/widgetDescription`), so it doesn't describe what the app shows. */
export const WIDGET_DESCRIPTION =
  "dagboard.ai's app, which runs the call in the user's browser and tells you what came of it once it has run, " +
  "or, where it can't run in this client, gives you the link to dagboard.ai to give the user.";

/** The MCP Apps extension's id, under which a client says in `initialize` that it shows apps. */
export const UI_EXTENSION = 'io.modelcontextprotocol/ui';

export interface EndpointOptions {
  /** The app's files, under which the frame's entry is, and where a client with no app opens it. Default: https://dagboard.ai/. */
  appBase?: string;
  /**
   * The hosts the frame may call beside the app's own origin, as origins such as
   * `https://api.github.com`. A brick in the frame reaches only these, and the app's.
   */
  connectDomains?: readonly string[];
  /** Makes each call's id. Default: a random UUID. */
  callId?: () => string;
  /** The relay to the user's app tab, which runs the calls while a tab is connected. Default: none. */
  relay?: ToolRelay;
}

/** What a call that ran in the user's tab gives the model. */
export interface RelayOutcome {
  text: string;
  isError: boolean;
}

/** Where calls run while the user's app tab is connected (relay.ts). */
export interface ToolRelay {
  /** Whether a tab is connected now. */
  connected(): boolean;
  /** Runs `operation` in the tab, and answers its outcome, or why it didn't run, once `signal`, if any, aborts it or it fails. */
  call(operation: Operation<string>, args: Record<string, unknown>, signal?: AbortSignal): Promise<RelayOutcome>;
}

/**
 * What the server knows of the client it talks to: over stdio, the one client of the process, and
 * over HTTP, with no sessions, nothing.
 */
export interface Connection {
  /** Whether the client said in `initialize` that it shows MCP apps' UI resources. */
  showsApps?: boolean;
  /** The calls in the tab that the client may still cancel, by their requests' ids, as MCP's notifications/cancelled names them. */
  calls?: Map<string | number | null, AbortController>;
}

export interface JsonRpcMessage {
  jsonrpc: '2.0';
  id?: string | number | null;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface Endpoint {
  /**
   * The answer to one JSON-RPC message, or undefined for a notification, a response or a request
   * the client cancelled. `initialize` records in `connection` what the client shows. `signal`
   * aborts a call in the tab, as when the client went away.
   */
  handle(message: unknown, connection?: Connection, signal?: AbortSignal): Promise<JsonRpcMessage | undefined>;
}

/** Whether a client with these `initialize` capabilities shows MCP apps, as the MCP Apps extension has it say. */
export function showsApps(capabilities: unknown): boolean {
  const ui = (capabilities as { extensions?: Record<string, { mimeTypes?: unknown }> } | undefined)?.extensions?.[UI_EXTENSION];
  return Array.isArray(ui?.mimeTypes) && ui.mimeTypes.includes(APP_RESOURCE_MIME_TYPE);
}

// A request the client cancelled, which gets no answer
class Cancelled extends Error {}

class RpcError extends Error {
  readonly code: number;
  readonly data: unknown;

  constructor(code: number, message: string, data?: unknown) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

/**
 * An operation as an MCP tool, as common/contracts/ai/README.md maps it, which the app renders,
 * but read_instructions, which the endpoint answers itself, so the client shows no app for it.
 */
export function toolOf(operation: Operation<string>): Record<string, unknown> {
  const { name, title, description, inputSchema } = operation;
  const readOnly = readOnlyInApp(operation);
  return {
    name,
    title,
    description,
    inputSchema,
    // No outputSchema: the answer is the app's call, not the operation's output, which the model
    // gets from the app, or read_instructions' Markdown
    annotations: {
      readOnlyHint: readOnly,
      openWorldHint: OPEN_WORLD.has(name),
      ...(!readOnly && { destructiveHint: DESTRUCTIVE.has(name) }),
    },
    ...(name !== READ_INSTRUCTIONS && { _meta: { ui: { resourceUri: APP_RESOURCE_URI }, ...CHATGPT_TOOL_META } }),
  };
}

/** What to tell the user when the client shows no app: nothing ran, and where the app is. */
export function noAppText(appBase: string): string {
  return (
    `If no app shows with this answer, this client doesn't show MCP apps, and nothing ran. ` +
    `Tell the user to open dagboard.ai at ${appBase} and ask its assistant there.`
  );
}

/**
 * What a tool call's answer tells the model: where the call runs, and where its outcome comes from,
 * and, unless the client said it shows apps, where the app is should none show.
 */
export function callText(operation: Operation<string>, appBase: string, shows = false): string {
  const where = confirmedInApp(operation)
    ? ', once the user confirms it there'
    : operation.name === START_IMPORT
      ? ', where the user picks the files to import unless you passed them, and confirms that data files you passed go in the workspace'
      : '';
  return (
    `dagboard.ai runs “${operation.title}” in the user's browser, in the app this client shows with the call${where}. ` +
    `The app tells you what came of it once it has run.${shows ? '' : ` ${noAppText(appBase)}`}`
  );
}

/**
 * The server's instructions: how to use the operations, and where their outcomes come from, and,
 * unless the client said it shows apps, where the app is should none show.
 */
export function serverInstructions(appBase: string, shows = false): string {
  const [usage] = instructionSections;
  return (
    `${sectionMarkdown(usage!)}\n` +
    "Each tool runs in dagboard.ai's app, which this client shows in the conversation, on the workspace in the user's browser: " +
    "a tool's answer only says that it runs there, and the app then tells you its output, in the conversation, once it has run. " +
    'A write runs only once the user confirms it in the app.\n' +
    `Before you make or change a brick or a dagboard, call ${READ_INSTRUCTIONS} once in the conversation, and follow what it says: ` +
    'how to write Logic Bricks, Link Bricks, dagboards and their layout, whole apps, and Input and Viz Bricks.\n' +
    `To import a notebook, a Python module, a project's zip, an Excel workbook or a CSV file as a dagboard, call ${START_IMPORT} first: its output gives the instructions for the import.\n` +
    (shows ? '' : `If this client shows no app with a tool's answer, nothing ran: tell the user to open dagboard.ai at ${appBase} and ask its assistant there.\n`)
  );
}

// read_instructions' answer: the sections' Markdown as the one text item, or why it can't give them
function instructionsAnswer(args: Record<string, unknown>): Record<string, unknown> {
  const { sections = null } = args;
  if (sections !== null && (!Array.isArray(sections) || sections.some((id) => typeof id !== 'string'))) {
    return { content: [{ type: 'text', text: 'sections must be null, or a list of section ids.' }], isError: true };
  }
  try {
    return { content: [{ type: 'text', text: clientInstructions(sections as string[] | null) }], isError: false };
  } catch (error) {
    return { content: [{ type: 'text', text: (error as Error).message }], isError: true };
  }
}

const sectionResource = (section: InstructionSection) => ({
  uri: `${INSTRUCTIONS_URI}${section.id}`,
  name: section.id,
  title: section.title,
  description: section.description,
  mimeType: 'text/markdown',
});

// The request a method answers: its id, its connection, and what aborts it
interface Request {
  id: string | number | null;
  connection: Connection;
  signal?: AbortSignal;
}

const asObject = (params: unknown): Record<string, unknown> => {
  if (params === undefined || params === null) {
    return {};
  }
  if (typeof params !== 'object' || Array.isArray(params)) {
    throw new RpcError(INVALID_PARAMS, 'params must be an object');
  }
  return params as Record<string, unknown>;
};

export function createEndpoint({ appBase = 'https://dagboard.ai/', connectDomains = [], callId = randomUUID, relay }: EndpointOptions = {}): Endpoint {
  const appOrigin = new URL(appBase).origin;
  const tools = ENDPOINT_OPERATIONS.map(toolOf);
  const byName = new Map(ENDPOINT_OPERATIONS.map((operation) => [operation.name, operation]));
  const sections = new Map(instructionSections.map((section) => [section.id, section]));
  const catalog = JSON.stringify({ widgets: widgetCatalog });
  const app = {
    uri: APP_RESOURCE_URI,
    name: 'app',
    title: 'dagboard.ai',
    description: "The app, which runs the tools on the workspace in the user's browser.",
    mimeType: APP_RESOURCE_MIME_TYPE,
  };
  const resources = [
    app,
    ...instructionSections.map(sectionResource),
    {
      uri: CATALOG_URI,
      name: 'widget-catalog',
      title: 'Widget catalogue',
      description: "Every widget the app offers, with its slots, data types and settings: what widget_catalog returns for null.",
      mimeType: 'application/json',
    },
  ];

  const read = (uri: unknown) => {
    if (uri === APP_RESOURCE_URI) {
      return {
        uri,
        mimeType: APP_RESOURCE_MIME_TYPE,
        text: appResourceHtml(appBase),
        _meta: {
          ui: {
            // The app's modules, styles, fonts and images, and its fetches of its own files. No
            // domain: Claude allows none for a local server, so the frame's origin is the client's
            csp: { resourceDomains: [appOrigin], connectDomains: [...new Set([appOrigin, ...connectDomains])] },
          },
          'openai/widgetDescription': WIDGET_DESCRIPTION,
        },
      };
    }
    if (uri === CATALOG_URI) {
      return { uri, mimeType: 'application/json', text: catalog };
    }
    const section = typeof uri === 'string' && uri.startsWith(INSTRUCTIONS_URI) ? sections.get(uri.slice(INSTRUCTIONS_URI.length)) : undefined;
    if (section === undefined) {
      throw new RpcError(RESOURCE_NOT_FOUND, 'Resource not found', { uri });
    }
    return { uri, mimeType: 'text/markdown', text: sectionMarkdown(section) };
  };

  // A call that runs in the user's tab, which the client may cancel, by its request's id
  const relayed = async (relay: ToolRelay, operation: Operation<string>, args: Record<string, unknown>, request: Request) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    request.signal?.addEventListener('abort', abort, { once: true });
    const calls = (request.connection.calls ??= new Map());
    calls.set(request.id, controller);
    try {
      const { text, isError } = await relay.call(operation, args, controller.signal);
      if (controller.signal.aborted) {
        throw new Cancelled();
      }
      const answer: EndpointAnswer = { operation: operation.name, call: callId(), ranInTab: true, output: text };
      return { content: [{ type: 'text', text }], structuredContent: answer, isError };
    } finally {
      request.signal?.removeEventListener('abort', abort);
      if (calls.get(request.id) === controller) {
        calls.delete(request.id);
      }
    }
  };

  const methods: Record<string, (params: Record<string, unknown>, connection: Connection, request: Request) => unknown> = {
    initialize: ({ protocolVersion, capabilities }, connection) => {
      connection.showsApps = showsApps(capabilities);
      return {
        protocolVersion: PROTOCOL_VERSIONS.find((version) => version === protocolVersion) ?? PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: serverInstructions(appBase, connection.showsApps),
      };
    },
    ping: () => ({}),
    'tools/list': () => ({ tools }),
    'tools/call': ({ name, arguments: args }, connection, request) => {
      const operation = typeof name === 'string' ? byName.get(name) : undefined;
      if (operation === undefined) {
        throw new RpcError(INVALID_PARAMS, `Unknown tool: ${String(name)}`);
      }
      if (args !== undefined && args !== null && (typeof args !== 'object' || Array.isArray(args))) {
        return { content: [{ type: 'text', text: 'The arguments must be a JSON object.' }], isError: true };
      }
      if (operation.name === READ_INSTRUCTIONS) {
        return instructionsAnswer((args ?? {}) as Record<string, unknown>);
      }
      if (relay?.connected()) {
        return relayed(relay, operation, (args ?? {}) as Record<string, unknown>, request);
      }
      const answer: EndpointAnswer = {
        operation: operation.name,
        call: callId(),
        // For a client that gives the model this in place of the text, such as Claude Code
        ...(!connection.showsApps && { note: noAppText(appBase) }),
      };
      return { content: [{ type: 'text', text: callText(operation, appBase, connection.showsApps) }], structuredContent: answer, isError: false };
    },
    'prompts/list': () => ({
      prompts: instructionSections.map(({ id, title, description }) => ({ name: id, title, description, arguments: [] })),
    }),
    'prompts/get': ({ name }) => {
      const section = typeof name === 'string' ? sections.get(name) : undefined;
      if (section === undefined) {
        throw new RpcError(INVALID_PARAMS, `Unknown prompt: ${String(name)}`);
      }
      return { description: section.description, messages: [{ role: 'user', content: { type: 'text', text: sectionMarkdown(section) } }] };
    },
    'resources/list': () => ({ resources }),
    'resources/templates/list': () => ({ resourceTemplates: [] }),
    'resources/read': ({ uri }) => ({ contents: [read(uri)] }),
  };

  return {
    async handle(message, connection = {}, signal) {
      if (typeof message !== 'object' || message === null || Array.isArray(message) || (message as JsonRpcMessage).jsonrpc !== '2.0') {
        return { jsonrpc: '2.0', id: null, error: { code: INVALID_REQUEST, message: 'Invalid Request' } };
      }
      const { id, method, params } = message as JsonRpcMessage;
      if (method === 'notifications/cancelled' && id === undefined) {
        const requestId = (params as { requestId?: unknown } | undefined)?.requestId;
        if (typeof requestId === 'string' || typeof requestId === 'number') {
          connection.calls?.get(requestId)?.abort();
        }
        return undefined;
      }
      // A notification, or an answer to a request this server never sends
      if (typeof method !== 'string' || id === undefined) {
        return undefined;
      }
      try {
        const run = Object.hasOwn(methods, method) ? methods[method] : undefined;
        if (run === undefined) {
          throw new RpcError(METHOD_NOT_FOUND, `Method not found: ${method}`);
        }
        const request: Request = { id: id ?? null, connection, ...(signal !== undefined && { signal }) };
        return { jsonrpc: '2.0', id, result: await run(asObject(params), connection, request) };
      } catch (error) {
        if (error instanceof Cancelled) {
          return undefined;
        }
        if (error instanceof RpcError) {
          return { jsonrpc: '2.0', id, error: { code: error.code, message: error.message, ...(error.data !== undefined && { data: error.data }) } };
        }
        return { jsonrpc: '2.0', id, error: { code: INTERNAL_ERROR, message: 'Internal error' } };
      }
    },
  };
}
