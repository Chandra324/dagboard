// The checker bricks that run the encoder vectors through a bridge's FunctionService (README.md):
// a Python bridge's here, as faasd-worker runs them, and the R bridge's in r-checker.ts. A Python
// brick's declared type comes from its annotations (common/workers/py/bridge_core/meta.py), so
// each data type a vector declares needs the annotation that declares it. The bridge reports the
// type it derived, which the runner checks.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { canonical } from '../compare.ts';
import { canonicalDataType } from './protojson.ts';

/** describe() and build(), which both checker bricks start with. */
export const CHECKER_PRELUDE = readFileSync(new URL('./checker.py', import.meta.url), 'utf8');

export type Direction = 'decode' | 'encode';

/** The checker bricks of one language. */
export interface Checker {
  /**
   * The source of the brick for `direction` that declares `dataType`: for decode, one taking it
   * and returning its description; for encode, one taking a description and returning it.
   * Throws for a type the language's bricks can't declare.
   */
  source(direction: Direction, dataType: unknown): string;
}

// meta.py maps these to scalar types. EPOCH and ISO8601 have no Python type, only their names.
const SCALARS: Record<string, string> = {
  FLOAT: 'float', INT: 'int', STRING: 'str', BOOL: 'bool', BYTES: 'bytes',
  TIMESTAMP: 'pandas.Timestamp', DATETIME: 'datetime.datetime', DATE: 'datetime.date',
  DATETIME64: 'numpy.datetime64', EPOCH: "'epoch'", ISO8601: "'iso8601'",
};

class NoAnnotation extends Error {
  name = 'NoAnnotation';
}

const cannot = (what: string): never => {
  throw new NoAnnotation(`no Python annotation declares ${what}`);
};

const scalar = (type: unknown): string =>
  (typeof type === 'string' && Object.hasOwn(SCALARS, type) ? SCALARS[type] : cannot(`the scalar type ${String(type ?? 'UNKNOWN')}`));

const types = (list: string[]): string => `list[${list.map(scalar).join(', ')}]`;

/**
 * The Python annotation that makes faasd-worker declare `dataType`, as test_meta.py shows them:
 * `list[float, list[str]]` is a series with a string index, and `list[list[float, str],
 * list[str]]` a dataframe. Throws for a type no annotation declares.
 */
export function annotation(dataType: unknown): string {
  const dt = canonicalDataType(dataType);
  if (typeof dt.scalar === 'string') {
    return scalar(dt.scalar);
  }
  if (dt.series) {
    return seriesAnnotation(dt.series);
  }
  if (dt.multimap) {
    return multimapAnnotation(dt.multimap);
  }
  if (dt.dataframe) {
    return dataframeAnnotation(dt.dataframe as Record<string, string[] | undefined>);
  }
  return cannot(canonical(dt));
}

function seriesAnnotation({ index = [], values, container = 'SERIES' }: { index?: string[]; values?: string; container?: string }): string {
  if (container === 'LIST' || container === 'NDARRAY') {
    const name = container === 'LIST' ? 'list' : 'numpy.ndarray';
    return index.length > 0 ? cannot(`a ${container} with index types`)
      : values === undefined ? name : `${name}[${scalar(values)}]`;
  }
  if (index.length === 0) {
    return container === 'SERIES' && values === undefined ? 'pandas.Series' : cannot(`a ${container} without index types`);
  }
  // meta.py takes a series whose index levels are a timestamp and two strings as a timeseries
  return `list[${scalar(values)}, ${types(index)}]`;
}

function multimapAnnotation({ values, container = 'MAP' }: { values?: string; container?: string }): string {
  if (values === undefined) {
    return container === 'MAP' ? 'dict' : cannot(`a ${container} without a value type`);
  }
  switch (container) {
    case 'MAP':
      return `dict[str, ${scalar(values)}]`;
    case 'ORDEREDMAP':
      return `collections.OrderedDict[str, ${scalar(values)}]`;
    case 'MULTIMAP':
      return `dict[str, list[${scalar(values)}]]`;
    default:
      return cannot(`the container ${container}`);
  }
}

function dataframeAnnotation({ rowsIndex = [], colsIndex = [], arrays = [] }: Record<string, string[] | undefined>): string {
  if (arrays.length === 0) {
    return rowsIndex.length === 0 && colsIndex.length === 0 ? 'pandas.DataFrame' : cannot('a dataframe with index types but no column types');
  }
  const groups = colsIndex.length > 0 ? [arrays, rowsIndex, colsIndex] : rowsIndex.length > 0 ? [arrays, rowsIndex] : [arrays];
  return groups.some((group) => group.length === 0)
    ? cannot('a dataframe with columns index types but no rows index types')
    : `list[${groups.map(types).join(', ')}]`;
}

/** The checker brick's source: the prelude, then a handle() that declares `dataType`. */
export function checkerSource(direction: Direction, dataType: unknown): string {
  const type = annotation(dataType);
  const handle = direction === 'decode'
    ? `def handle(x: ${type}) -> str:\n    return describe(x)`
    : `def handle(d: str) -> ${type}:\n    return build(d)`;
  return `${CHECKER_PRELUDE.replace(/\n+$/, '')}\n\n\n${handle}\n`;
}

/** The Python bridges' checker bricks. */
export const PYTHON_CHECKER: Checker = { source: checkerSource };

/**
 * The checker brick's function id: a temporary function, like mq-init fixture 41's, named by its
 * direction and a hash of its source, so a second run saves over the first.
 */
export function checkerId(direction: Direction, dataType: unknown, checker: Checker = PYTHON_CHECKER): string {
  const hash = createHash('sha256').update(checker.source(direction, dataType)).digest('hex').slice(0, 12);
  return `_private/org.test.encoder_${direction}_${hash}`;
}
