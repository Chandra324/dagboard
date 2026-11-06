import { widgetManifestSchema } from '@microquant/contracts/widgets';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import { describe, expect, it } from 'vitest';

import { getInputType } from './FormField.tsx';

type Rule = {
  if: { properties: { container: { const: string } } };
  then: { properties: { type: { enum: string[] } } };
};

// A widget.json names each setting's input by its type and container, from the pairs
// the schema allows, so the form must have an input for each of them.
const { setting } = (
  widgetManifestSchema as {
    $defs: {
      setting: { allOf: Rule[]; properties: { container: { enum: string[] } } };
    };
  }
).$defs;
const pairs = setting.allOf.flatMap((rule) =>
  rule.then.properties.type.enum.map(
    (type) => [rule.if.properties.container.const, type] as const
  )
);

describe("the settings form's inputs", () => {
  it('cover every container the schema allows a setting', () => {
    expect(new Set(pairs.map(([container]) => container))).toEqual(
      new Set(setting.properties.container.enum)
    );
  });

  it.each(pairs.filter(([c, t]) => !(c == 'scalar' && t == 'css')))(
    'have an input for a %s of %s',
    (container, type) => {
      const field = { name: 'x', type, container } as FormVariable;
      expect(getInputType(field).inputType).not.toBeNull();
    }
  );

  it("take css settings out, to the editor's CSS tab", () => {
    expect(pairs).toContainEqual(['scalar', 'css']);
    const css = {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
    } as FormVariable;
    expect(getInputType(css).inputType).toBeNull();
  });
});
