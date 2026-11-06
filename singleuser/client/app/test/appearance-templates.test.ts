// Each setting's templates in the app's appearance (src/appearance.json), evaluated with the
// setting's default value. The snapshot was recorded with expr-eval, before ui-core's own evaluator
// replaced it, so it shows each template still evaluates as it did.
import { parseValueFromTemplate } from '@microquant/ui-core/core/appearance/utils/parseValueFromTemplate.ts';
import { expect, test } from 'vitest';
import { APP_APPEARANCE } from '../src/appearance.ts';

const templates = APP_APPEARANCE.fields.flatMap((field) =>
  Object.entries(field.template).map(([key, template]) => ({
    name: `${field.name}: ${key}`,
    template,
    value: field.defaultValue,
  })),
);

for (const { name, template, value } of templates) {
  test(name, () => {
    expect(parseValueFromTemplate(template, { $val: value })).toMatchSnapshot();
  });
}
