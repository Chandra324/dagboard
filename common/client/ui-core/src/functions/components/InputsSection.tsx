import { Stack } from '@mantine/core';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { useState } from 'react';

import { FormField } from '../../core/common/CommonForm/components/FormField.tsx';

interface InputsSectionProps {
  namedValues: NamedVariable[];
  setNamedValues: (value: React.SetStateAction<NamedVariable[]>) => void;
  errorsMap: Record<string, string | null>;
  validateField: (field: NamedVariable, val: unknown) => string | undefined;
  onFieldValidationChange: (
    fieldName: string,
    error: string | undefined
  ) => void;
}

/**
 * Whether a field's new value clears it: no value, or an empty number field. An empty text is a
 * value of a `str` input, so it doesn't.
 */
export function clearsInput(field: NamedVariable, val: unknown): boolean {
  return val == null || (val === '' && field.type !== 'str');
}

/**
 * What an input's field shows: its fixture, or else its default, which a run uses when the
 * input has no fixture. A field cleared shows empty, with the default as its placeholder.
 */
export function inputField(
  field: NamedVariable,
  cleared: boolean
): { field: NamedVariable; value: unknown } {
  const { fixtureValue, defaultValue } = field;
  if (fixtureValue !== undefined || defaultValue == null) {
    return { field, value: fixtureValue };
  }
  const shown =
    typeof defaultValue === 'number' || typeof defaultValue === 'string'
      ? String(defaultValue)
      : undefined;

  return cleared
    ? {
        field: shown === undefined ? field : { ...field, placeholder: shown },
        value: '',
      }
    : { field, value: defaultValue };
}

export const InputsSection = ({
  namedValues,
  setNamedValues,
  errorsMap,
  validateField,
  onFieldValidationChange,
}: InputsSectionProps) => {
  // ** global state ** //

  // ** local state ** //
  // the defaulted inputs whose fields were cleared, which show empty until typed in again
  const [cleared, setCleared] = useState<ReadonlySet<string>>(new Set());

  // ** local vars ** //

  // ** handlers ** //
  return (
    <Stack>
      {namedValues.map((namedValue) => {
        const { name, fixtureValue, defaultValue } = namedValue;
        const shown = inputField(namedValue, cleared.has(name));

        return (
          <FormField
            field={shown.field}
            key={name}
            value={shown.value}
            error={errorsMap[name] ?? null}
            onChange={(_, val) => {
              // a defaulted input cleared has no fixture, so a run uses its default
              const clears =
                defaultValue != null && clearsInput(namedValue, val);
              const fixture = clears ? undefined : val;
              setCleared((old) => {
                if (old.has(name) === clears) return old;
                const next = new Set(old);
                if (clears) next.add(name);
                else next.delete(name);
                return next;
              });
              setNamedValues((old) => [
                ...old.map((ov) =>
                  ov.name == name
                    ? ({ ...ov, fixtureValue: fixture } as NamedVariable)
                    : ov
                ),
              ]);

              if (errorsMap[name] != null) {
                const err = validateField(namedValue, fixture);
                onFieldValidationChange(name, err);
              }
            }}
            onBlur={() => {
              const err = validateField(namedValue, fixtureValue);
              onFieldValidationChange(name, err);
            }}
            withTypeHints
          />
        );
      })}
    </Stack>
  );
};
