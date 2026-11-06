// A brick's metadata from its code alone, without R: what R/run.R's describe() answers,
// read from the roxygen tags above handle() and its formals' defaults, as R/types.R reads them. A
// library's bricks are described this way when the app is built, so the app lists them, and opens
// a sample that uses them, without loading webR. The library's checks compare it with describe()
// in webR for each brick.
//
// It reads less R than describe(), which runs the code, and throws on what it can't read:
// - handle() is assigned at the start of a line, `handle <- function(`, the last such line;
// - a default is a literal: a number, an integer such as 12L, a string, TRUE, FALSE, NULL or an NA,
//   or a negative number;
// - brick_kind, brick_secrets and brick_cache, where a brick sets them, are a string, c() of
//   strings and a string;
// - the brick gives no input_fixtures.

import type { JsonObject, JsonValue } from '@bufbuild/protobuf';

/** The scalar types by the names a tag gives them, as types.R's SCALAR_TYPES. */
const SCALAR_TYPES: Record<string, string> = {
  numeric: 'FLOAT', double: 'FLOAT', float: 'FLOAT',
  integer: 'INT', int: 'INT',
  character: 'STRING', string: 'STRING', str: 'STRING',
  url: 'URL', markdown: 'MARKDOWN', html: 'HTML',
  logical: 'BOOL', bool: 'BOOL',
  POSIXct: 'TIMESTAMP', timestamp: 'TIMESTAMP',
  datetime: 'DATETIME', datetime64: 'DATETIME64', epoch: 'EPOCH', iso8601: 'ISO8601',
  Date: 'DATE', date: 'DATE',
  raw: 'BYTES', bytes: 'BYTES',
};

/** The containers by name, with the type system's message and container, as types.R's CONTAINERS. */
const CONTAINERS: Record<string, [string, string]> = {
  vector: ['series', 'LIST'], array: ['series', 'NDARRAY'], matrix: ['series', 'NDARRAY'],
  series: ['series', 'SERIES'], timeseries: ['series', 'TIMESERIES'],
  'data.frame': ['dataframe', ''],
  list: ['multimap', 'MAP'], map: ['multimap', 'MAP'], orderedmap: ['multimap', 'ORDEREDMAP'],
  multimap: ['multimap', 'MULTIMAP'], pairs: ['multimap', 'ORDEREDMULTIMAP'],
};

const TIMESERIES_INDEX = ['TIMESTAMP', 'STRING', 'STRING'];

/** The kinds brick_kind may name, as run.R's BRICK_KINDS. */
const BRICK_KINDS = ['link'];

/** What brick_cache may say, as run.R's BRICK_CACHES. */
const BRICK_CACHES = ['auto', 'never', 'always'];

const ENTRY_POINT = /^handle\s*(?:<-|=)\s*function\s*\(/;

const STRING_TYPES = ['STRING', 'URL', 'MARKDOWN', 'HTML'];

// The groups of scalar types that convert to each other, as encode.R's SCALAR_GROUPS
const SCALAR_GROUPS: Record<string, number> = {
  FLOAT: 1, INT: 1, STRING: 2, URL: 2, BOOL: 3, TIMESTAMP: 4, DATETIME: 4, DATETIME64: 4, DATE: 4, EPOCH: 4, ISO8601: 4, BYTES: 5,
};

/** A brick's code that this reader can't describe as describe() would. */
export class UnreadableBrick extends Error {
  override name = 'UnreadableBrick';
}

// An R expression of a type, or of a default: a name, a call, a string or a number
type Expr =
  | { kind: 'name'; name: string }
  | { kind: 'call'; head: string; args: { name?: string; value: Expr }[] }
  | { kind: 'string'; value: string }
  | { kind: 'number'; text: string };

// The tokens of the R that types and literals are made of
function tokens(text: string): string[] {
  const out: string[] = [];
  const re = /\s*(?:("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|((?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)L?)|([A-Za-z.][A-Za-z0-9._]*|`[^`]+`)|(.))/y;
  let match: RegExpExecArray | null;
  while (re.lastIndex < text.length && (match = re.exec(text)) !== null) {
    if (match[0].trim() === '') break;
    out.push(match[1] ?? match[2] ?? match[3] ?? match[4]);
  }
  return out;
}

const unquote = (token: string): string =>
  token.slice(1, -1).replace(/\\(.)/g, (_, c: string) => ({ n: '\n', t: '\t', r: '\r', '0': '\0' })[c] ?? c);

// Parses one expression of names, calls, strings and numbers, or throws
function parse(text: string): Expr {
  const toks = tokens(text);
  let i = 0;
  const fail = (): never => {
    throw new UnreadableBrick(`can't read ${text}`);
  };
  const expr = (): Expr => {
    const token = toks[i++] ?? fail();
    if (token === '-') {
      const value = expr();
      // -Inf, as literal() reads it, is the one negated name a default may be
      if (value.kind === 'name' && value.name === 'Inf') return { kind: 'number', text: '-Inf' };
      return value.kind === 'number' ? { kind: 'number', text: `-${value.text}` } : fail();
    }
    if (/^["']/.test(token)) return { kind: 'string', value: unquote(token) };
    if (/^(?:\d|\.\d)/.test(token)) return { kind: 'number', text: token };
    if (!/^[A-Za-z.`]/.test(token)) fail();
    const name = token.startsWith('`') ? token.slice(1, -1) : token;
    if (toks[i] !== '(') return { kind: 'name', name };
    i++;
    const args: { name?: string; value: Expr }[] = [];
    while (toks[i] !== ')') {
      if (args.length > 0) {
        if (toks[i++] !== ',') fail();
      }
      if (/^[A-Za-z.]/.test(toks[i] ?? '') && toks[i + 1] === '=' && toks[i + 2] !== '=') {
        const argName = toks[i];
        i += 2;
        args.push({ name: argName, value: expr() });
      } else {
        args.push({ value: expr() });
      }
    }
    i++;
    return { kind: 'call', head: name, args };
  };
  const out = expr();
  if (i !== toks.length) fail();
  return out;
}

// What R's deparse1 gives for a type expression, which types.R's errors quote
const deparse = (e: Expr): string =>
  e.kind === 'name' ? e.name : e.kind === 'string' ? JSON.stringify(e.value) : e.kind === 'number' ? e.text
    : `${e.head}(${e.args.map(({ name, value }) => (name ? `${name} = ${deparse(value)}` : deparse(value))).join(', ')})`;

const typeError = (text: string, why: string): never => {
  throw new UnreadableBrick(`the type ${text} ${why}`);
};

const scalarType = (e: Expr): string | undefined => (e.kind === 'name' ? SCALAR_TYPES[e.name] : undefined);

function scalarTypes(e: Expr, text: string): string[] {
  if (e.kind === 'call' && e.head === 'c') {
    return e.args.flatMap(({ value }) => scalarTypes(value, text));
  }
  return [scalarType(e) ?? typeError(text, `names ${deparse(e)}, which isn't a scalar type`)];
}

const oneScalar = (e: Expr, text: string): string => {
  const types = scalarTypes(e, text);
  return types.length === 1 ? types[0] : typeError(text, 'takes one type of values');
};

/** The DataType, in protojson, that a tag's type text declares, as types.R's parse_type. */
// A @param tag's type, whose error names the parameters it is for, as describe() does
function paramType(who: string, text: string): JsonObject {
  try {
    return parseType(text);
  } catch (e) {
    if (e instanceof UnreadableBrick) throw new UnreadableBrick(`@param ${who}: ${e.message}`);
    throw e;
  }
}

export function parseType(text: string): JsonObject {
  let e: Expr;
  try {
    e = parse(text);
  } catch {
    return typeError(text, "doesn't parse");
  }
  const scalar = scalarType(e);
  if (scalar !== undefined) {
    return { scalar };
  }
  const name = e.kind === 'name' ? e.name : e.kind === 'call' ? e.head : '';
  const container = CONTAINERS[name] ?? typeError(text, "isn't a type");
  const args = e.kind === 'call' ? e.args : [];
  const values = args.filter(({ name }) => name === undefined).map(({ value }) => value);
  const named = Object.fromEntries(args.filter(({ name }) => name !== undefined).map(({ name, value }) => [name!, value]));
  const allowed = container[0] === 'series' ? (container[1] === 'SERIES' ? ['index'] : []) : container[0] === 'dataframe' ? ['index', 'columns'] : [];
  const unknown = Object.keys(named).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    typeError(text, `takes no ${unknown.join(', ')}`);
  }
  if (container[0] === 'dataframe') {
    const df: JsonObject = {};
    if (named.index) df.rowsIndex = scalarTypes(named.index, text);
    if (named.columns) df.colsIndex = scalarTypes(named.columns, text);
    if (values.length > 0) df.arrays = values.map((value) => oneScalar(value, text));
    return { dataframe: df };
  }
  if (values.length > 1) {
    typeError(text, 'takes one type of values');
  }
  const body: JsonObject = {};
  if (values.length === 1) body.values = oneScalar(values[0], text);
  if (container[0] === 'series') {
    if (named.index) body.index = scalarTypes(named.index, text);
    if (container[1] === 'TIMESERIES') body.index = [...TIMESERIES_INDEX];
  }
  body.container = container[1];
  return { [container[0]]: body };
}

/**
 * The type a tag's words start with, and the rest, or undefined when the first word isn't a type,
 * as types.R's split_type: a word, then any arguments in balanced parentheses.
 */
export function splitType(text: string): { text: string; rest: string } | undefined {
  text = text.trim();
  const word = /^[A-Za-z][A-Za-z0-9._]*/.exec(text)?.[0];
  if (word === undefined) {
    return undefined;
  }
  let end = word.length;
  if (text[end] === '(') {
    let depth = 0;
    let i = end;
    for (; i < text.length; i++) {
      depth += Number(text[i] === '(') - Number(text[i] === ')');
      if (depth === 0) break;
    }
    if (depth !== 0) {
      return undefined;
    }
    end = i + 1;
  }
  if (!(word in SCALAR_TYPES) && !(word in CONTAINERS)) {
    return undefined;
  }
  return { text: text.slice(0, end), rest: text.slice(end).trim() };
}

/** A @return's types: a list(name = type, ...) gives named outputs, as types.R's parse_return. */
function parseReturn(text: string): [string, JsonObject][] {
  let e: Expr | undefined;
  try {
    e = parse(text);
  } catch {
    e = undefined;
  }
  if (e?.kind === 'call' && e.head === 'list' && e.args.length > 0 && e.args.every(({ name }) => name !== undefined && name !== '')) {
    return e.args.map(({ name, value }) => [name!, parseType(deparse(value))]);
  }
  return [['', parseType(text)]];
}

/** The roxygen block above line `first` (0-based), without its #' marks, as types.R's roxygen_block. */
function roxygenBlock(lines: string[], first: number): string[] {
  let i = first - 1;
  while (i >= 0 && /^\s*#'/.test(lines[i])) i--;
  return lines.slice(i + 1, first).map((line) => line.replace(/^\s*#' ?/, ''));
}

interface Tags {
  doc: string;
  params: Map<string, JsonObject | undefined>;
  returns: [string, JsonObject][] | undefined;
}

/** The tags whose text is the doc's, as roxygen's explicit title, description and details. */
const DOC_TAGS = ['title', 'description', 'details'];

/**
 * The block's doc and tags, as types.R's read_roxygen. The doc is the text before the first tag,
 * then each @title, @description and @details, a paragraph each, with their lines' breaks kept.
 */
function readRoxygen(block: string[]): Tags {
  const doc: string[] = [];
  const tags: string[] = [];
  let inDoc = true;
  for (const line of block) {
    const [, tag, text] = /^\s*@([A-Za-z]+)\s*(.*)$/s.exec(line) ?? [];
    if (tag !== undefined && DOC_TAGS.includes(tag)) {
      // a paragraph of its own, after any text before it
      if (doc.length > 0 && doc[doc.length - 1] !== '') doc.push('');
      if (text !== '') doc.push(text);
      inDoc = true;
    } else if (/^\s*@/.test(line)) {
      tags.push(line);
      inDoc = false;
    } else if (inDoc) {
      doc.push(line);
    } else {
      tags[tags.length - 1] += ` ${line}`;
    }
  }
  const params = new Map<string, JsonObject | undefined>();
  let returns: [string, JsonObject][] | undefined;
  for (const tag of tags) {
    const [, name, rest] = /^\s*@([A-Za-z]+)\s*(.*)$/s.exec(tag) ?? [];
    if (name === 'param') {
      const who = /^\S+/.exec(rest)?.[0];
      if (who === undefined) continue;
      const split = splitType(rest.slice(who.length));
      const type = split === undefined ? undefined : paramType(who, split.text);
      for (const param of who.split(',')) {
        params.set(param, type);
      }
    } else if (name === 'return' || name === 'returns') {
      const split = splitType(rest);
      if (split !== undefined) {
        returns = parseReturn(split.text);
      }
    }
  }
  const text = doc.map((line) => line.trimEnd());
  const kept = text.flatMap((line, i) => (line === '' ? [] : [i]));
  return { doc: kept.length === 0 ? '' : text.slice(kept[0], kept[kept.length - 1] + 1).join('\n'), params, returns };
}

// A default's value: a literal, as R evaluates it, or `none` for NULL
type Literal = { type: 'INT' | 'FLOAT' | 'STRING' | 'BOOL'; value: number | string | boolean } | { type: 'NA' } | { type: 'NULL' };

const NAS: Record<string, true> = { NA: true, NA_integer_: true, NA_real_: true, NA_character_: true };

function literal(text: string): Literal {
  let e: Expr;
  try {
    e = parse(text);
  } catch {
    throw new UnreadableBrick(`a library brick's default is a literal, not ${text.trim()}`);
  }
  if (e.kind === 'string') return { type: 'STRING', value: e.value };
  if (e.kind === 'number') {
    if (e.text.endsWith('L')) return { type: 'INT', value: Number(e.text.slice(0, -1)) };
    return { type: 'FLOAT', value: e.text === '-Inf' ? -Infinity : Number(e.text) };
  }
  if (e.kind === 'name') {
    if (e.name === 'TRUE' || e.name === 'FALSE') return { type: 'BOOL', value: e.name === 'TRUE' };
    if (e.name === 'NULL') return { type: 'NULL' };
    if (NAS[e.name]) return { type: 'NA' };
    if (e.name === 'Inf') return { type: 'FLOAT', value: Infinity };
  }
  throw new UnreadableBrick(`a library brick's default is a literal, not ${text.trim()}`);
}

const jsonDouble = (value: number): JsonValue =>
  Number.isNaN(value) ? 'NaN' : value === Infinity ? 'Infinity' : value === -Infinity ? '-Infinity' : value;

/** A default's wire_types.Value, in protojson, by the declared type, as encode.R's encode_value. */
function encodeDefault(value: Literal, declared: JsonObject | undefined, name: string): JsonObject {
  if (value.type === 'NULL') {
    return { none: {} };
  }
  if (declared !== undefined && !('scalar' in declared)) {
    throw new UnreadableBrick(`${name}'s default is a scalar, which this reader encodes only as a scalar type`);
  }
  if (value.type === 'NA') {
    return { none: {} };
  }
  const st = (declared?.scalar as string | undefined) ?? value.type;
  if (SCALAR_GROUPS[st] !== SCALAR_GROUPS[value.type]) {
    throw new UnreadableBrick(`${name}'s default is ${value.type}, not the ${st} its tag declares`);
  }
  if (st === 'INT') {
    if (!Number.isInteger(value.value)) {
      throw new UnreadableBrick(`${name}'s default isn't whole, as its type INT needs`);
    }
    return { scalar: { int: String(value.value) } };
  }
  if (st === 'FLOAT') return { scalar: { float: jsonDouble(value.value as number) } };
  if (STRING_TYPES.includes(st)) return { scalar: { string: value.value as string } };
  return { scalar: { bool: value.value as boolean } };
}

// The text inside handle()'s parentheses, from the one after `start`
function formalsText(code: string, start: number): string {
  let depth = 1;
  let quote = '';
  for (let i = start; i < code.length; i++) {
    const c = code[i];
    if (quote !== '') {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '#') {
      i = code.indexOf('\n', i) === -1 ? code.length : code.indexOf('\n', i);
    } else if ('([{'.includes(c)) {
      depth++;
    } else if (')]}'.includes(c) && --depth === 0) {
      return code.slice(start, i);
    }
  }
  throw new UnreadableBrick("handle()'s parentheses don't close");
}

// The formals, split at the commas between them, without their comments: each name and its
// default's text. A # inside a string is the string's, as R reads it.
function formals(text: string): { name: string; defaultText?: string }[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let part = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote !== '') {
      if (c === '\\') {
        part += c + (text[i + 1] ?? '');
        i++;
        continue;
      }
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '#') {
      const end = text.indexOf('\n', i);
      i = end === -1 ? text.length : end - 1;
      continue;
    } else if ('([{'.includes(c)) {
      depth++;
    } else if (')]}'.includes(c)) {
      depth--;
    } else if (c === ',' && depth === 0) {
      parts.push(part);
      part = '';
      continue;
    }
    part += c;
  }
  parts.push(part);
  return parts.map((part) => part.trim()).filter((part) => part !== '').map((part) => {
    const [, name, defaultText] = /^`?([A-Za-z.][A-Za-z0-9._]*|\.\.\.)`?\s*(?:=\s*([\s\S]*))?$/.exec(part) ?? [];
    if (name === undefined) {
      throw new UnreadableBrick(`can't read handle()'s formal ${part}`);
    }
    return { name, ...(defaultText !== undefined && { defaultText }) };
  });
}

// A top-level assignment of a literal, such as brick_kind <- "link", or undefined
function topLevel(lines: string[], name: string): string | undefined {
  const re = new RegExp(`^${name.replace('.', '\\.')}\\s*(?:<-|=)\\s*(.*)$`);
  let found: string | undefined;
  for (const line of lines) {
    const match = re.exec(line);
    if (match) found = match[1].replace(/#[^\n]*$/, '').trim();
  }
  return found;
}

/**
 * The FunctionMetadata, in protojson, that R/run.R's describe() gives for an R brick's code: its
 * inputs with their types and defaults, its outputs, its doc, kind, secrets and cache. Throws
 * UnreadableBrick where the code's R is more than this reader reads, and on a type that isn't
 * one, as describe() does.
 */
export function describeBrick(code: string): JsonObject {
  const lines = code.replace(/\r\n?/g, '\n').split('\n');
  let first = lines.length - 1;
  while (first >= 0 && !ENTRY_POINT.test(lines[first])) first--;
  if (first === -1) {
    throw new UnreadableBrick("Code does not contain expected entrypoint: 'handle <- function(...)'");
  }
  if (topLevel(lines, 'input_fixtures') !== undefined) {
    throw new UnreadableBrick("a library brick gives no input_fixtures yet: this reader can't encode them");
  }
  const tags = readRoxygen(roxygenBlock(lines, first));
  const text = lines.slice(first).join('\n');
  const inputs = formals(formalsText(text, ENTRY_POINT.exec(lines[first])![0].length)).filter(({ name }) => name !== '...').map(({ name, defaultText }) => {
    let type = tags.params.get(name);
    const spec: JsonObject = {};
    if (defaultText !== undefined) {
      const value = literal(defaultText);
      spec.defaultValue = encodeDefault(value, type, name);
      if (type === undefined && value.type !== 'NULL' && value.type !== 'NA') type = { scalar: value.type };
    }
    return { name, spec: { ...(type !== undefined && { dataType: type }), ...spec } };
  });
  const metadata: JsonObject = {
    inputs,
    outputs: (tags.returns ?? []).map(([name, dataType]) => ({ name, dataType })),
  };
  if (tags.doc !== '') metadata.doc = tags.doc;
  const kind = topLevel(lines, 'brick_kind');
  if (kind !== undefined) {
    const value = literal(kind);
    if (value.type !== 'STRING' || !BRICK_KINDS.includes(value.value as string)) {
      throw new UnreadableBrick(`brick_kind is ${kind}: it should be "link", for a Link Brick, or left out for a Logic Brick`);
    }
    metadata.kind = value.value;
  }
  const secrets = topLevel(lines, 'brick_secrets');
  if (secrets !== undefined) {
    const e = parse(secrets);
    const names = e.kind === 'string' ? [e.value] : e.kind === 'call' && e.head === 'c' && e.args.every(({ value }) => value.kind === 'string')
      ? e.args.map(({ value }) => (value as { value: string }).value) : undefined;
    if (names === undefined || names.some((secret) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(secret))) {
      throw new UnreadableBrick(`brick_secrets is ${secrets}: it lists the secrets' names, such as c("TWELVEDATA_API_KEY")`);
    }
    if (names.length > 0) metadata.secrets = [...new Set(names)];
  }
  const cache = topLevel(lines, 'brick_cache');
  if (cache !== undefined) {
    const value = literal(cache);
    if (value.type !== 'STRING' || !BRICK_CACHES.includes(value.value as string)) {
      throw new UnreadableBrick(`brick_cache is ${cache}: it should be "never", "always", or left out`);
    }
    if (value.value !== 'auto') metadata.cache = value.value;
  }
  return metadata;
}
