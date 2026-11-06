import { describe, expect, it } from 'vitest';
import { canonical } from '../src/compare.ts';
import { canonicalDataType, canonicalValue, timestamp } from '../src/encoder/protojson.ts';

describe('canonicalValue', () => {
  it('drops defaults outside a oneof, and keeps them inside one', () => {
    expect(canonicalValue({ scalar: { string: '' } })).toEqual({ scalar: { string: '' } });
    expect(canonicalValue({ scalar: { bool: false } })).toEqual({ scalar: { bool: false } });
    expect(canonicalValue({ none: {} })).toEqual({ none: {} });
    expect(canonicalValue({ series: {} })).toEqual({ series: {} });
    expect(canonicalValue({ multimap: { ints: { items: [{ name: '', value: '0' }] } } }))
      .toEqual({ multimap: { ints: { items: [{}] } } });
  });

  it("reads the gateway's protojson, with every unpopulated field, as the compact form", () => {
    // From mq-init fixture 44's response
    const gateway = {
      series: {
        index: { dimensions: [{ name: 'id', values: { strings: { items: ['a', 'b'] }, masked: {} }, size: 2 }] },
        values: { floats: { items: [4, 3] }, masked: {} },
        sparse: [],
      },
    };
    expect(canonicalValue(gateway)).toEqual({
      series: { index: { dimensions: [{ name: 'id', size: 2, values: { strings: { items: ['a', 'b'] } } }] }, values: { floats: { items: [4, 3] } } },
    });
    expect(canonicalValue({ series: { index: null, values: null, sparse: [] } })).toEqual({ series: {} });
    expect(canonicalValue({ series: { index: { dimensions: [{ name: '', size: 0 }] }, values: {} } }))
      .toEqual({ series: { index: { dimensions: [{}] } } });
  });

  it('writes int64 as a string, and reads it as a number too', () => {
    expect(canonicalValue({ scalar: { int: 40 } })).toEqual({ scalar: { int: '40' } });
    expect(canonicalValue({ series: { values: { ints: { items: ['-9223372036854775808', 7] } } } }))
      .toEqual({ series: { values: { ints: { items: ['-9223372036854775808', '7'] } } } });
    expect(() => canonicalValue({ scalar: { int: '9223372036854775808' } })).toThrow("$.scalar.int: \"9223372036854775808\" isn't an int64");
  });

  it('rounds float fields to float32, but not doubles', () => {
    expect(canonicalValue({ scalar: { float: 0.1 } })).toEqual({ scalar: { float: 0.1 } });
    expect(canonicalValue({ series: { values: { floats: { items: [0.1, 16777217] } } } }))
      .toEqual({ series: { values: { floats: { items: [0.10000000149011612, 16777216] } } } });
    expect(canonicalValue({ multimap: { floats: { items: [{ name: 'a', value: 0.1 }] } } }))
      .toEqual({ multimap: { floats: { items: [{ name: 'a', value: 0.10000000149011612 }] } } });
    expect(canonicalValue({ series: { values: { doubles: { items: [0.1, 16777217] } } } }))
      .toEqual({ series: { values: { doubles: { items: [0.1, 16777217] } } } });
    expect(() => canonicalValue({ multimap: { doubles: { items: [] } } })).toThrow('$.multimap.doubles: MultiMap has no field doubles');
  });

  it('keeps NaN, the infinities and -0', () => {
    const value = canonicalValue({ series: { values: { floats: { items: ['NaN', 'Infinity', '-Infinity', -0, '1.5', 1e39] } } } });
    expect(canonical(value)).toBe('{"series":{"values":{"floats":{"items":["NaN","Infinity","-Infinity",-0,1.5,"Infinity"]}}}}');
    expect(canonical(canonicalValue({ multimap: { floats: { items: [{ name: 'a', value: -0 }] } } })))
      .toBe('{"multimap":{"floats":{"items":[{"name":"a","value":-0}]}}}');
  });

  it('writes timestamps in UTC, and bytes as standard base64', () => {
    expect(canonicalValue({ scalar: { timestamp: '2024-01-02T05:04:05.5+02:00' } })).toEqual({ scalar: { timestamp: '2024-01-02T03:04:05.500Z' } });
    expect(canonicalValue({ scalar: { bytes: { type_ref: 'x', value: '-_8' } } })).toEqual({ scalar: { bytes: { typeRef: 'x', value: '+/8=' } } });
  });

  it('reads enum numbers and snake_case names', () => {
    expect(canonicalValue({ series: { values: { strings: { items: ['a'] }, masked: { 0: 1 } } } }))
      .toEqual({ series: { values: { masked: { 0: 'NULL' }, strings: { items: ['a'] } } } });
    expect(canonicalValue({ dataframe: { rows_index: { dimensions: [{ size: 1 }] } } })).toEqual({ dataframe: { rowsIndex: { dimensions: [{ size: 1 }] } } });
  });

  it('throws on what the contract has no room for', () => {
    expect(() => canonicalValue({ scalar: { float: 1, int: '1' } })).toThrow('$.scalar.int: Scalar sets both float and int, which are in a oneof');
    expect(() => canonicalValue({ series: { rowIndex: {} } })).toThrow('$.series.rowIndex: Series has no field rowIndex');
    expect(() => canonicalValue({ scalar: { timestamp: '2024-01-02T03:04:05' } })).toThrow("isn't an RFC 3339 time with a zone");
    expect(() => canonicalValue({ series: { sparse: 1 } })).toThrow('$.series.sparse: expected a list');
    expect(() => canonicalValue([])).toThrow('$: expected a Value object');
  });
});

describe('canonicalDataType', () => {
  it("reads the gateway's full form as the compact one", () => {
    expect(canonicalDataType({ series: { index: [], values: 'UNKNOWN', container: 'SERIES' } })).toEqual({ series: {} });
    expect(canonicalDataType({ multimap: { values: 'FLOAT', container: 'MAP' } })).toEqual({ multimap: { values: 'FLOAT' } });
    expect(canonicalDataType({ dataframe: { rowsIndex: [], colsIndex: [], arrays: [] } })).toEqual({ dataframe: {} });
    expect(canonicalDataType({ scalar: 'UNKNOWN' })).toEqual({ scalar: 'UNKNOWN' });
    expect(canonicalDataType({ series: { index: [50, 'STRING'], container: 3 } })).toEqual({ series: { container: 'TIMESERIES', index: ['TIMESTAMP', 'STRING'] } });
  });

  it('throws on a type the enum lacks', () => {
    expect(() => canonicalDataType({ scalar: 'DECIMAL' })).toThrow('$.scalar: "DECIMAL" isn\'t a ScalarType');
  });
});

describe('timestamp', () => {
  it.each([
    ['2024-01-02T03:04:05Z', '2024-01-02T03:04:05Z'],
    ['2024-01-02T03:04:05.000Z', '2024-01-02T03:04:05Z'],
    ['2024-01-02T03:04:05.1Z', '2024-01-02T03:04:05.100Z'],
    ['2024-01-02T03:04:05.1234Z', '2024-01-02T03:04:05.123400Z'],
    ['2024-01-02T03:04:05.123456789Z', '2024-01-02T03:04:05.123456789Z'],
    ['1970-01-01T01:00:00+01:00', '1970-01-01T00:00:00Z'],
    ['1969-12-31T19:30:00-05:00', '1970-01-01T00:30:00Z'],
    ['0001-01-01T00:00:00Z', '0001-01-01T00:00:00Z'],
  ])('writes %s as %s', (text, expected) => {
    expect(timestamp(text)).toBe(expected);
  });
});
