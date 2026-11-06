import { describe, expect, it } from 'vitest';

import {
  fromNamedInputSpec,
  toNamedInputSpec,
} from './named-input-spec-converter.ts';

describe("a function node's input", () => {
  it("keeps a default of None in a list or a map, as the examples' files.read_table and db.sqlite.query have", () => {
    const inputs = [
      {
        name: 'columns',
        spec: {
          dataType: { series: { container: 'LIST' as const, values: 'STRING' as const } },
          defaultValue: { none: {} },
        },
      },
      {
        name: 'params',
        spec: {
          dataType: { multimap: { container: 'MAP' as const, values: 'STRING' as const } },
          defaultValue: { none: {} },
        },
      },
    ];
    for (const input of inputs) {
      expect(toNamedInputSpec(fromNamedInputSpec(input)).spec?.defaultValue).toStrictEqual({ none: {} });
    }
  });
});
