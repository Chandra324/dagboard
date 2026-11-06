import type { FormFieldConfig } from './Appearance.types.ts';

/** Each setting's default value, by name: the appearance when nothing is stored. */
export function defaultValuesOf(fields: FormFieldConfig[]) {
  return fields.reduce((acc: Record<string, unknown>, field) => {
    acc[field.name] = field.defaultValue;
    return acc;
  }, {});
}
