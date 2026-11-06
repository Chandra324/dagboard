// FormGroups.tsx
import { Fieldset, Stack } from '@mantine/core';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import type {
  Prettify,
  ValuesFromFields,
} from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';

import { FormField } from './FormField.tsx';

interface FormGroupsProps<F extends readonly FormVariable[]> {
  groupFields: FormVariable[];
  allFields: F;
  values: Prettify<ValuesFromFields<F>>;
  errorsMap: Record<string, string | null>;
  onFieldChange: (name: string, newValue: unknown) => void;
  onFieldBlur: (name: string) => void;
  withTypeHints?: boolean;
  sectionsDefaultClosed?: boolean;
}

export function FormGroups<F extends readonly FormVariable[]>({
  groupFields,
  allFields,
  values,
  errorsMap,
  onFieldChange,
  onFieldBlur,
  withTypeHints,
  sectionsDefaultClosed,
}: FormGroupsProps<F>) {
  // partition by `group`
  const byGroup = groupFields.reduce<Record<string, FormVariable[]>>(
    (acc, f) => {
      const key = f.group ?? '__NO_GROUP__';
      (acc[key] ||= []).push(f);
      return acc;
    },
    {}
  );

  return (
    <Stack gap="xs">
      {Object.entries(byGroup).map(([grpKey, fields]) => {
        if (grpKey === '__NO_GROUP__') {
          return fields.map((f) => {
            const idx = allFields.findIndex((x) => x.name === f.name);
            const autoFocus = idx === 0 && !f.disabled;
            return (
              <FormField
                key={f.name}
                field={f}
                value={values[f.name as keyof ValuesFromFields<F>]}
                error={errorsMap[f.name]}
                onChange={onFieldChange}
                onBlur={onFieldBlur}
                autoFocus={autoFocus}
                withTypeHints={withTypeHints}
                sectionsDefaultClosed={sectionsDefaultClosed}
              />
            );
          });
        } else {
          return (
            <Fieldset key={grpKey} legend={grpKey} c="dimmed">
              <Stack gap="xs">
                {fields.map((f) => {
                  const idx = allFields.findIndex((x) => x.name === f.name);
                  const autoFocus = idx === 0 && !f.disabled;
                  return (
                    <FormField
                      key={f.name}
                      field={f}
                      value={values[f.name as keyof ValuesFromFields<F>]}
                      error={errorsMap[f.name]}
                      onChange={onFieldChange}
                      onBlur={onFieldBlur}
                      autoFocus={autoFocus}
                      withTypeHints={withTypeHints}
                      sectionsDefaultClosed={sectionsDefaultClosed}
                    />
                  );
                })}
              </Stack>
            </Fieldset>
          );
        }
      })}
    </Stack>
  );
}
