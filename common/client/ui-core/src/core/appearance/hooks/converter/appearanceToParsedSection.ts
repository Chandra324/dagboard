import { merge } from 'lodash-es';

import type {
  AppearanceSection,
  FormFieldConfig,
} from '../../Appearance.types.ts';
import { buildNestedObjectFromTemplateKey } from '../../utils/buildNestedObjectFromTemplateKey.ts';
import { parseValueFromTemplate } from '../../utils/parseValueFromTemplate.ts';

/**
 * Assembles one section of the appearance from the settings' values, through each setting's template.
 * A setting the values lack, such as one added after the appearance was saved, is left out, so the
 * section keeps its reader's default rather than taking undefined, and a template that calls a
 * function, such as normalColorPalette, isn't called without a value.
 */
export function appearanceToParsedSection(
  fields: FormFieldConfig[],
  values: Record<string, unknown>,
  section: AppearanceSection,
  conditionalMap?: Record<string, boolean>
) {
  return fields.reduce(
    (acc: Record<string, unknown>, field: FormFieldConfig) => {
      if (!(field.name in values)) {
        return acc;
      }
      const fieldTemplates = Object.entries(field.template);

      const parsedSettings = fieldTemplates.reduce(
        (acc, [templateKey, templateValue]) => {
          if (templateKey.startsWith(section)) {
            if (conditionalMap && conditionalMap[templateKey] === false) {
              return acc;
            }

            const newTemplateKey = templateKey.replace(`${section}.`, '');
            const parsedValue = parseValueFromTemplate(templateValue, {
              $val: values[field.name],
            });

            const nestedObject = buildNestedObjectFromTemplateKey(
              newTemplateKey,
              parsedValue
            );

            return merge({}, acc, nestedObject);
          } else {
            return acc;
          }
        },
        {}
      );

      return merge({}, acc, parsedSettings);
    },
    {} as Record<string, unknown>
  );
}
