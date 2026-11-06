// A FunctionService with canned answers for the encoder vectors' checker bricks, so the tests
// need no stack. It answers as the gateway does when every vector passes: a checker brick
// declares the type its id was made for, a decode checker describes the vector whose wire value
// it gets, and an encode checker sends the wire value of the vector whose native value it gets,
// or fails with INTERNAL for a vector that has none. An override changes one answer.

import { canonical } from '../src/compare.ts';
import { checkerId, type Direction } from '../src/encoder/checker.ts';
import { canonicalNative } from '../src/encoder/description.ts';
import { canonicalValue } from '../src/encoder/protojson.ts';
import type { EncoderVector } from '../src/encoder/vectors.ts';
import type { Reply } from '../src/target.ts';
import { FakeTarget, fail, ok } from './fake-target.ts';

export const SAVE = 'mq.faasd.FunctionService/SaveTmpFunction';
export const COMPUTE = 'mq.faasd.FunctionService/Compute';

/** An answer for one vector's check instead of the canned one, or undefined to keep it. */
export type Override = (id: string, direction: Direction) => Reply | undefined;

interface Body {
  function_id?: string;
  function_code?: { function_id: string };
  inputs?: { items: { value: { scalar?: { string?: string } } }[] };
}

/** The gateway's answer to Compute when the checker brick returns `value`. */
export const output = (id: string, value: unknown): Reply =>
  ok({ functionId: id, logs: [], outputs: { items: [{ name: '', value }] } });

export function functionService(vectors: EncoderVector[], override: Override = () => undefined): FakeTarget {
  const checkers = new Map<string, { direction: Direction; dataType: unknown }>();
  for (const v of vectors) {
    for (const direction of ['decode', 'encode'] as const) {
      checkers.set(checkerId(direction, v.dataType), { direction, dataType: v.dataType });
    }
  }
  const find = (direction: Direction, dataType: unknown, matches: (v: EncoderVector) => boolean): EncoderVector => {
    const found = vectors.filter((v) => v.directions.includes(direction) && canonical(v.dataType) === canonical(dataType) && matches(v));
    if (found.length !== 1) {
      throw new Error(`${found.length} vectors match this ${direction} call`);
    }
    return found[0];
  };
  return new FakeTarget((method, raw) => {
    const body = raw as Body;
    if (method === SAVE) {
      const checker = checkers.get(body.function_code!.function_id);
      if (!checker) {
        return fail(5, 'no such checker');
      }
      const declared = checker.dataType;
      return ok(checker.direction === 'decode'
        ? { inputs: [{ name: 'x', spec: { dataType: declared, defaultValue: null, fixture: null } }], outputs: [{ name: '', dataType: { scalar: 'STRING' } }] }
        : { inputs: [{ name: 'd', spec: { dataType: { scalar: 'STRING' } } }], outputs: [{ name: '', dataType: declared }] });
    }
    if (method !== COMPUTE) {
      return fail(12, `no ${method}`);
    }
    const id = body.function_id!;
    const checker = checkers.get(id);
    if (!checker) {
      return fail(5, `Missing function '${id}'`);
    }
    const input = body.inputs!.items[0].value;
    if (checker.direction === 'decode') {
      const wire = canonical(canonicalValue(input));
      const v = find('decode', checker.dataType, (x) => canonical(x.wire) === wire);
      return override(v.id, 'decode') ?? output(id, { scalar: { string: JSON.stringify(v.native) } });
    }
    const native = canonical(canonicalNative(JSON.parse(input.scalar!.string!)));
    const v = find('encode', checker.dataType, (x) => canonical(x.native) === native);
    return override(v.id, 'encode') ?? (v.wire ? output(id, v.wire) : fail(13, 'Value out of range'));
  });
}
