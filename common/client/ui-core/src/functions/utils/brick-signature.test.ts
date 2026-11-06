import { describe, expect, it } from 'vitest';

import type { Scope } from '../../core/tenant/scope.ts';
import {
  brickPlace,
  brickSignature,
  signatureText,
} from './brick-signature.ts';
import { functionNameToInfo } from './fn-utils.ts';

const SCOPE = {
  org: 'local',
  rootOrg: 'local',
  privateBucket: 'mine',
} as Scope;

const place = (id: string) => brickPlace(functionNameToInfo(id, SCOPE));

describe("a brick's signature", () => {
  it('names each input and output with its type, as the graph names it', () => {
    const signature = brickSignature({
      inputs: [
        {
          name: 'ts',
          spec: {
            dataType: { series: { values: 'FLOAT', container: 'SERIES' } },
          },
        },
        { name: 'period', spec: { dataType: { scalar: 'INT' } } },
        { name: 'table', spec: { dataType: { dataframe: {} } } },
      ],
      outputs: [
        { name: 'trend', dataType: { series: { values: 'FLOAT', container: 'LIST' } } },
        { name: 'labels', dataType: { multimap: { values: 'STRING', container: 'MAP' } } },
      ],
    });
    expect(signature).toEqual({
      inputs: [
        { name: 'ts', type: 'float series' },
        { name: 'period', type: 'int' },
        { name: 'table', type: 'dataframe' },
      ],
      outputs: [
        { name: 'trend', type: 'float array' },
        { name: 'labels', type: 'str scalarmap' },
      ],
    });
    expect(signatureText(signature)).toBe(
      'ts: float series, period: int, table: dataframe → trend: float array, labels: str scalarmap'
    );
  });

  it("says unknown for a type it can't read, and nothing for a brick without slots", () => {
    expect(
      brickSignature({ inputs: [{ name: 'x' }], outputs: [{ name: 'y', dataType: {} }] })
    ).toEqual({
      inputs: [{ name: 'x', type: 'unknown' }],
      outputs: [{ name: 'y', type: 'unknown' }],
    });
    expect(signatureText(brickSignature({}))).toBe('');
  });

  it('shows a slot with no name, such as the one value a brick returns, as its type alone', () => {
    const signature = brickSignature({
      inputs: [
        { name: 'x', spec: { dataType: { scalar: 'FLOAT' } } },
        { name: 'y', spec: { dataType: { scalar: 'FLOAT' } } },
      ],
      outputs: [{ name: '', dataType: { scalar: 'INT' } }],
    });
    expect(signatureText(signature)).toBe('x: float, y: float → int');
    expect(signatureText(brickSignature({ outputs: [{ dataType: { scalar: 'STRING' } }] }))).toBe(' → str');
  });
});

describe('where a brick is kept', () => {
  it("is the user's own bricks, then the module, for the user's own", () => {
    expect(place('mine/trend.decompose')).toMatchObject({
      path: ['Your bricks', 'trend'],
      own: true,
      name: 'decompose',
    });
    expect(place('mine/double')).toMatchObject({
      path: ['Your bricks'],
      own: true,
      name: 'double',
    });
  });

  it("is microquant, the library and the module for the app's built-ins", () => {
    expect(place('_root.lib/brickutils/txt.uppercase')).toEqual({
      path: ['microquant', 'brickutils', 'txt'],
      own: false,
      about: "From the app's brickutils library",
      name: 'uppercase',
    });
  });

  it("is the source and the module for a source's brick, and the org and bucket for an org's", () => {
    expect(place('rates/fx.convert')).toMatchObject({
      path: ['rates', 'fx'],
      own: false,
      name: 'convert',
    });
    expect(place('acme.shared/math.sqrt')).toMatchObject({
      path: ['acme', 'shared', 'math'],
      own: false,
      name: 'sqrt',
    });
  });
});
