import { namesItself } from '@microquant/model/core/i18n/appearance-texts';
import { tText } from '@microquant/model/core/i18n/locale';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';

import type { FormFieldConfig } from '../../Appearance.types.ts';

/**
 * The edition's appearance settings as the editor's form fields, in the chosen language: each one's
 * label, section, group and options' labels, but an option that names itself, as a font does
 * (appearance-texts.ts). The settings keep them in English.
 */
export function appearanceToFormFields(
  fields: FormFieldConfig[],
  disabledFieldMap?: Record<string, boolean>
) {
  return fields.map((field) => {
    const {
      name,
      validation: validationRegex,
      template: _template,
      defaultValue: _defaultValue,
      ...rest
    } = field;

    const disabled =
      disabledFieldMap &&
      (Object.keys(disabledFieldMap).some((key) => key === '*')
        ? disabledFieldMap['*']
        : disabledFieldMap[name]);

    const isValid = (value: unknown) => {
      if (validationRegex === undefined) return undefined;
      const regex = new RegExp(validationRegex);
      return regex.test(value as string) ? undefined : 'Invalid value';
    };

    const { label, section, group, options } = rest;
    return {
      ...rest,
      ...(label !== undefined && { label: tText(label) }),
      ...(section !== undefined && { section: tText(section) }),
      ...(group !== undefined && { group: tText(group) }),
      ...(Array.isArray(options) && {
        options: options.map((option) =>
          typeof option === 'object' &&
          'label' in option &&
          'value' in option &&
          typeof option.label === 'string' &&
          !namesItself(option)
            ? { ...option, label: tText(option.label) }
            : option
        ),
      }),
      name,
      disabled,
      isValid,
    } as FormVariable;
  });
}
