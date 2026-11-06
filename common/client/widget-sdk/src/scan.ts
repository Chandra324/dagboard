// The static checks of an outside widget's code, as bridge_core.scan's are of Python:
// its script and stylesheet, read without running them, with code-scan.json's rules, for
// the single-user monoserver's CodeReview Scan, where the user decides whether to trust them, and
// for the extensions registry's automated checks (multi-user's publisher). A widget runs in a sandboxed frame whose policy
// refuses text run as code and every connection (widget-sdk's frame-document.ts), so most findings
// are code trying what the frame won't let it do, which is worth knowing all the same. The rules:
// - dynamic-code: eval, Function, a timer given text, a function made through `.constructor`, and
//   a global looked up by a name the scan can't read;
// - network: fetch, XMLHttpRequest, WebSocket, EventSource, WebTransport, sendBeacon and import(),
//   RTCPeerConnection, which the frame's policy doesn't cover, and navigating the frame, which
//   reaches a host once before the app stops the widget; in a stylesheet, @import and url(), apart
//   from the data: and blob: URLs the frame allows;
// - unreadable: a script that doesn't parse, and code a person can't read: minified, obfuscated,
//   or a long base64 or hex literal.
// The script is parsed with acorn, which the caller passes, so the SDK depends on no parser, as an
// own widget's is (the monoserver's widgets/created.ts), and never run. A
// name declared once, as a const of literal text, reads as its text, as a bundler leaves the SDK's
// own names: `globalThis[PORT_GLOBAL]` is a lookup the scan can read.

import type { ReviewFile, ScanFinding, ScannedFile, ScanRule } from '@microquant/contracts/code-review';

// The longest line a person reads, in characters: a longer one is minified code's
const LONG_LINE = 1000;
// The shortest literal read as encoded data, in characters, as bridge_core.scan's
const LONG_LITERAL = 256;
// How many names an obfuscator's, such as _0x3f2a, make a script unreadable
const OBFUSCATED_NAMES = 3;

// The globals that reach other hosts, and those of them the frame's policy doesn't cover (frame-document.ts)
const NETWORK = new Set(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport']);
const UNBLOCKED = new Set(['RTCPeerConnection', 'webkitRTCPeerConnection']);
const TIMERS = new Set(['setTimeout', 'setInterval']);
// The names of the frame's global object
const GLOBALS = new Set(['window', 'self', 'globalThis']);
// The nodes whose names that aren't references are ones the code declares
const BINDINGS = new Set([
  'VariableDeclarator', 'FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ClassDeclaration', 'ClassExpression', 'CatchClause',
  'ImportSpecifier', 'ImportDefaultSpecifier', 'ImportNamespaceSpecifier',
]);

const REFUSED = "the widget's frame doesn't allow it";
const URL = /^(?:https?|wss?|ftps?):\/\/(?:[^/?#@]*@)?(\[[0-9a-f:.]*\]|[^/?#:@\s]*)(?=[:/?#]|$)/i;
const HOST = /^(\[[0-9a-f:.]+\]|[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*)$/i;
const BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
const HEX = /^(?:[0-9a-fA-F]{2})+$/;

/** A JavaScript parser, as acorn's `parse`: it gives an ESTree program, with each node's location. */
export type ParseScript = (
  code: string,
  options: { ecmaVersion: 'latest'; sourceType: 'script' | 'module'; locations: true; allowHashBang: true },
) => unknown;

/**
 * A widget file's findings, in line order, and the hosts it names when it has a network finding, as
 * code-scan.json has a file's. A script is parsed with `parse`, such as acorn's.
 */
export function scanWidgetFile({ path, text }: ReviewFile, parse: ParseScript): ScannedFile {
  const code = text.replace(/\r\n?/g, '\n');
  const { findings, literals } = /\.css$/i.test(path) ? scanStylesheet(code) : scanScript(code, parse);
  const long = code.split('\n').findIndex((line) => line.length > LONG_LINE);
  if (long !== -1) {
    const length = code.split('\n')[long]!.length;
    findings.push(finding('unreadable', 'minified', long + 1, null, `Line ${long + 1} has ${length.toLocaleString('en')} characters, as minified code has, so a person can't read it`));
  }
  findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0));
  const network = findings.some(({ rule }) => rule === 'network');
  const hosts = network ? sorted([...findings.flatMap(({ hosts }) => hosts), ...literals.flatMap((literal) => hostOf(literal, true) ?? [])]) : [];
  return { file: path, hosts, findings };
}

interface Found {
  findings: ScanFinding[];
  /** The text literals, whose URLs the file names. */
  literals: string[];
}

// ** Scripts ** //

interface Node {
  type: string;
  start: number;
  loc?: { start: { line: number; column: number } };
  [key: string]: unknown;
}

function scanScript(code: string, parse: ParseScript): Found {
  let program: Node;
  try {
    program = parseScript(parse, code, 'script');
  } catch (err) {
    try {
      program = parseScript(parse, code, 'module');
    } catch {
      const loc = (err as { loc?: { line: number; column: number } }).loc;
      const why = (err instanceof Error ? err.message : String(err)).replace(/ \(\d+:\d+\)$/, '');
      return { findings: [finding('unreadable', null, loc?.line ?? null, loc === undefined ? null : loc.column + 1, `It doesn't parse, so it wasn't checked: ${why}`)], literals: [] };
    }
  }
  resolveConstants(program);
  const findings: ScanFinding[] = [];
  const literals: string[] = [];
  const obfuscated = new Map<string, Node>();
  const add = (rule: ScanRule, name: string, node: Node, message: string, hosts: string[] = []) => {
    const { line, column } = node.loc!.start;
    findings.push(finding(rule, name, line, column + 1, message, hosts));
  };
  visit(program, (node, parent, key) => {
    const callee = (parent?.type === 'CallExpression' || parent?.type === 'NewExpression') && key === 'callee' ? parent : undefined;
    switch (node.type) {
      case 'Identifier': {
        const name = node.name as string;
        if (/^_0x[0-9a-f]{4,}$/i.test(name) && !obfuscated.has(name)) {
          obfuscated.set(name, node);
        }
        if (isReference(parent, key)) {
          checkGlobal(name, node, callee, add);
        }
        break;
      }
      case 'MemberExpression': {
        const property = propertyName(node);
        const object = node.object as Node;
        if (object.type === 'Identifier' && GLOBALS.has(object.name as string)) {
          if (property === undefined) {
            add('dynamic-code', `${object.name as string}[…]`, node, `Looks up a global of ${object.name as string} by a name the scan can't read, which can hide what it calls`);
          } else {
            checkGlobal(property, node, callee, add);
          }
        } else if (property === 'sendBeacon') {
          add('network', 'sendBeacon', node, contacts(`${callee === undefined ? 'Uses' : 'Calls'} sendBeacon`, firstArgument(callee)), hostsOf(firstArgument(callee)));
        } else if (property === 'constructor' && callee !== undefined && (callee.arguments as Node[]).length > 0) {
          add('dynamic-code', 'constructor', node, "Calls a constructor through .constructor, which can make a function from text: the widget's frame refuses that");
        } else if ((property === 'assign' || property === 'replace') && callee !== undefined && isLocation(object)) {
          navigation(node, callee.arguments as Node[], add);
        }
        break;
      }
      case 'AssignmentExpression': {
        const target = node.left as Node;
        if (isLocation(target) || (target.type === 'MemberExpression' && propertyName(target) === 'href' && isLocation(target.object as Node))) {
          navigation(node, [node.right as Node], add);
        }
        break;
      }
      case 'ImportExpression':
      case 'ImportDeclaration': {
        const source = node.source as Node;
        const [name, what] = node.type === 'ImportExpression' ? ['import()', 'Calls import()'] : ['import', 'Imports a module'];
        add('network', name, node, contacts(what, source), hostsOf(source));
        break;
      }
      case 'Literal':
        if (typeof node.value === 'string') {
          literals.push(node.value);
          checkLiteral(node.value, node, add);
        }
        break;
      case 'TemplateElement': {
        const cooked = (node.value as { cooked?: string | null }).cooked;
        if (typeof cooked === 'string') {
          literals.push(cooked);
          checkLiteral(cooked, node, add);
        }
        break;
      }
    }
  });
  if (obfuscated.size >= OBFUSCATED_NAMES) {
    const [name, node] = [...obfuscated].sort(([, a], [, b]) => a.start - b.start)[0]!;
    add('unreadable', 'obfuscated', node, `It names things like ${name}, as obfuscators do, so a person can't read it`);
  }
  return { findings, literals };
}

const parseScript = (parse: ParseScript, code: string, sourceType: 'script' | 'module'): Node =>
  parse(code, { ecmaVersion: 'latest', sourceType, locations: true, allowHashBang: true }) as Node;

// Gives each reference to a constant its text, as `constant`: a name the script declares once, as
// a const whose value is literal text. A name it also declares another way, such as a parameter,
// isn't one, since the scan doesn't follow scopes.
function resolveConstants(program: Node): void {
  const texts = new Map<string, string>();
  const declared = new Map<string, number>();
  const references: Node[] = [];
  visit(program, (node, parent, key) => {
    if (node.type === 'VariableDeclaration' && node.kind === 'const') {
      for (const { id, init } of node.declarations as { id: Node; init: Node | null }[]) {
        const text = init === null ? undefined : prefixOf(init);
        if (id.type === 'Identifier' && text?.whole === true) {
          texts.set(id.name as string, text.text);
        }
      }
    } else if (node.type === 'Identifier') {
      const name = node.name as string;
      if (isReference(parent, key)) {
        references.push(node);
      } else if (BINDINGS.has(parent?.type ?? '')) {
        declared.set(name, (declared.get(name) ?? 0) + 1);
      }
    }
  });
  for (const node of references) {
    const name = node.name as string;
    if (texts.has(name) && declared.get(name) === 1) {
      node.constant = texts.get(name);
    }
  }
}

type Add = (rule: ScanRule, name: string, node: Node, message: string, hosts?: string[]) => void;

// A use of a global, as a name or a property of the frame's global object
function checkGlobal(name: string, node: Node, callee: Node | undefined, add: Add): void {
  const verb = callee === undefined ? 'Uses' : 'Calls';
  const args = (callee?.arguments ?? []) as Node[];
  if (NETWORK.has(name)) {
    add('network', name, node, contacts(`${verb} ${name}`, firstArgument(callee)), hostsOf(firstArgument(callee)));
  } else if (UNBLOCKED.has(name)) {
    add('network', name, node, `${verb} ${name}, which can reach other hosts: the widget's frame doesn't stop it`);
  } else if (name === 'eval') {
    add('dynamic-code', name, node, `${verb} eval, which runs text as code: the widget's frame refuses it`);
  } else if (name === 'Function' && callee !== undefined) {
    add('dynamic-code', name, node, "Makes a function from text with Function, which runs it as code: the widget's frame refuses it");
  } else if (TIMERS.has(name) && args.length > 0 && isText(args[0]!)) {
    add('dynamic-code', name, node, `Gives ${name} text, which it runs as code: the widget's frame refuses it`);
  }
}

// What a use of something that reaches other hosts contacts, by the URL `target` gives, as
// bridge_core.scan says it
function contacts(what: string, target: Node | undefined): string {
  const hosts = hostsOf(target);
  if (hosts.length > 0) {
    return `${what}, which contacts ${hosts.join(', ')}: ${REFUSED}`;
  }
  if (target === undefined || prefixOf(target) !== undefined) {
    return `${what}, which reaches other hosts: ${REFUSED}`;
  }
  return `${what} on a host the scan can't read, since it isn't a literal: ${REFUSED}`;
}

// A navigation of the frame, which sends a request to the URL it's given
function navigation(node: Node, args: Node[], add: Add): void {
  const hosts = hostsOf(args[0]);
  const where = hosts.length > 0 ? `to ${hosts.join(', ')}, which reaches that host` : 'to another page, which reaches its host';
  add('network', 'location', node, `Navigates its frame ${where} once before the app stops the widget`, hosts);
}

// A long base64 or hex literal, or a data: URL's
function checkLiteral(value: string, node: Node, add: Add): void {
  const data = /^data:[^,]*;base64,/i.exec(value);
  const packed = (data === null ? value : value.slice(data[0].length)).replace(/\s+/g, '');
  if (packed.length < LONG_LITERAL) {
    return;
  }
  const kind = HEX.test(packed) ? 'hex' : BASE64.test(packed) && /\d/.test(packed) && /[A-Z]/.test(packed) && /[a-z]/.test(packed) ? 'base64' : undefined;
  if (kind !== undefined) {
    add('unreadable', kind, node, `Holds a ${kind} literal of ${packed.length.toLocaleString('en')} characters, which a person can't read`);
  }
}

// Whether an identifier is read as a variable, rather than a property's name, a label, or a name the code declares
function isReference(parent: Node | undefined, key: string): boolean {
  if (parent === undefined) {
    return false;
  }
  switch (parent.type) {
    case 'MemberExpression':
      return key !== 'property' || parent.computed === true;
    case 'Property':
    case 'MethodDefinition':
    case 'PropertyDefinition':
      return key !== 'key' || parent.computed === true;
    case 'VariableDeclarator':
      return key !== 'id';
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return key !== 'id' && key !== 'params';
    case 'ClassDeclaration':
    case 'ClassExpression':
      return key !== 'id';
    case 'CatchClause':
      return key !== 'param';
    case 'LabeledStatement':
    case 'BreakStatement':
    case 'ContinueStatement':
    case 'MetaProperty':
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
    case 'ExportSpecifier':
      return false;
    default:
      return true;
  }
}

// A member's property name, when the code gives it: `a.b` and `a['b']`
function propertyName(member: Node): string | undefined {
  const property = member.property as Node;
  if (member.computed !== true) {
    return property.type === 'Identifier' ? property.name as string : undefined;
  }
  const text = prefixOf(property);
  return text?.whole === true ? text.text : undefined;
}

// Whether an expression is the frame's location: `location`, or a `location` of the window or document
function isLocation(node: Node): boolean {
  return (node.type === 'Identifier' && node.name === 'location') || (node.type === 'MemberExpression' && propertyName(node) === 'location');
}

// Whether a timer's argument is text rather than a function: a string, a template, a constant or a sum with one
function isText(node: Node): boolean {
  return (node.type === 'Literal' && typeof node.value === 'string') || node.type === 'TemplateLiteral' || typeof node.constant === 'string'
    || (node.type === 'BinaryExpression' && node.operator === '+' && (isText(node.left as Node) || isText(node.right as Node)));
}

// The text an expression starts with, when the code gives it, and whether that's all of it
function prefixOf(node: Node): { text: string; whole: boolean } | undefined {
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return { text: node.value, whole: true };
  }
  if (typeof node.constant === 'string') {
    return { text: node.constant, whole: true };
  }
  if (node.type === 'TemplateLiteral') {
    const [first] = node.quasis as Node[];
    const cooked = (first?.value as { cooked?: string | null } | undefined)?.cooked;
    return typeof cooked === 'string' ? { text: cooked, whole: (node.expressions as Node[]).length === 0 } : undefined;
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = prefixOf(node.left as Node);
    return left === undefined ? undefined : { text: left.text, whole: false };
  }
  return undefined;
}

// The host a URL names, when it starts with a literal
function hostsOf(target: Node | undefined): string[] {
  const text = target === undefined ? undefined : prefixOf(target);
  const host = text === undefined ? undefined : hostOf(text.text, text.whole);
  return host === undefined ? [] : [host];
}

const firstArgument = (call: Node | undefined): Node | undefined => (call?.arguments as Node[] | undefined)?.[0];

// Each node of a syntax tree in source order, with its parent and the key the parent holds it at,
// without recursion, so a deeply nested script can't overflow the stack
function visit(root: Node, onNode: (node: Node, parent: Node | undefined, key: string) => void): void {
  const stack: [Node, Node | undefined, string][] = [[root, undefined, '']];
  while (stack.length > 0) {
    const [node, parent, key] = stack.pop()!;
    onNode(node, parent, key);
    const children: [Node, Node, string][] = [];
    for (const [name, value] of Object.entries(node)) {
      if (name === 'loc') {
        continue;
      }
      for (const child of Array.isArray(value) ? value : [value]) {
        if (isNode(child)) {
          children.push([child, node, name]);
        }
      }
    }
    stack.push(...children.reverse());
  }
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

// ** Stylesheets ** //

function scanStylesheet(code: string): Found {
  // Comments as spaces, so the matches keep their places
  const css = code.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (comment) => comment.replace(/[^\n]/g, ' '));
  const findings: ScanFinding[] = [];
  const literals: string[] = [];
  const at = (index: number) => {
    const before = css.slice(0, index).split('\n');
    return { line: before.length, column: before.at(-1)!.length + 1 };
  };
  const imports: [number, number][] = [];
  for (const match of css.matchAll(/@import\s+(?:url\(\s*)?(["']?)([^"')\s;]*)\1/gi)) {
    const url = match[2]!;
    imports.push([match.index, match.index + match[0].length]);
    literals.push(url);
    const host = hostOf(url, true);
    const { line, column } = at(match.index);
    findings.push(finding('network', '@import', line, column, `Imports ${host === undefined ? `the stylesheet ${quoted(url)}` : `a stylesheet from ${host}`} with @import: ${REFUSED}`, host === undefined ? [] : [host]));
  }
  for (const match of css.matchAll(/url\(\s*(["']?)([\s\S]*?)\1\s*\)/gi)) {
    const url = match[2]!.trim();
    if (imports.some(([start, end]) => match.index >= start && match.index < end) || /^(?:data|blob):/i.test(url)) {
      continue;
    }
    literals.push(url);
    const host = hostOf(url, true);
    const { line, column } = at(match.index);
    findings.push(finding('network', 'url()', line, column, `Loads ${host === undefined ? quoted(url) : `a file from ${host}`} with url(): ${REFUSED}`, host === undefined ? [] : [host]));
  }
  return { findings, literals };
}

// ** Findings ** //

function finding(rule: ScanRule, name: string | null, line: number | null, column: number | null, message: string, hosts: string[] = []): ScanFinding {
  return { rule, name, line, column, message, hosts: sorted(hosts) };
}

/**
 * The host a URL names at the start of `text`, in lower case, as bridge_core.scan reads one. When
 * `whole` is false, the text may go on, so a host that reaches its end may be cut short and isn't one.
 */
function hostOf(text: string, whole: boolean): string | undefined {
  const match = URL.exec(text);
  const host = match?.[1]?.toLowerCase();
  if (host === undefined || host === '' || !HOST.test(host) || (match![0].length === text.length && !whole)) {
    return undefined;
  }
  return host;
}

const sorted = (values: string[]): string[] => [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

// A URL for a message, cut to 80 characters
const quoted = (text: string): string => JSON.stringify(text.length <= 80 ? text : `${text.slice(0, 79)}…`);
