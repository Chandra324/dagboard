import { useCallback, useMemo, useState } from 'react';
import { variableError } from '@microquant/model/dashboards/utils/variable-error';

import type {
  FormVariable,
  Prettify,
  ValuesFromFields,
} from '../CommonForm.types.ts';

interface CommonFormStateProps<F extends readonly FormVariable[]> {
  fields: F;
  values: Prettify<ValuesFromFields<F>>;
  onDataChange?: (values: Prettify<ValuesFromFields<F>>) => void;
  isDirty?: boolean;
  canSaveWhileClean?: boolean;
  sectionsDefaultClosed?: boolean;
}

export function useCommonFormState<F extends readonly FormVariable[]>({
  fields,
  values,
  onDataChange,
  isDirty = false,
  canSaveWhileClean = false,
  sectionsDefaultClosed = false,
}: CommonFormStateProps<F>) {
  const [errorsMap, setErrorsMap] = useState<Record<string, string | null>>(
    () =>
      fields.reduce<Record<string, string | null>>((acc, f) => {
        acc[f.name] = null;
        return acc;
      }, {})
  );

  // partition fields by section
  const fieldsBySection = useMemo(() => {
    const result: Record<string, FormVariable[]> = {};
    fields.forEach((f) => {
      const key = f.section ?? '__NO_SECTION__';
      (result[key] ||= []).push(f);
    });
    return result;
  }, [fields]);

  // all section keys (for accordion)
  const allSectionKeys = useMemo(
    () =>
      Array.from(
        new Set(fields.map((f) => f.section).filter((s) => s !== undefined))
      ) as string[],
    [fields]
  );

  const [openedSections, setOpenedSections] = useState<string[]>(
    sectionsDefaultClosed ? [] : allSectionKeys
  );

  const isValid = useMemo(
    () => Object.values(errorsMap).every((e) => e === null),
    [errorsMap]
  );

  const isSubmitButtonDisabled = useMemo(
    () => !isValid || (!canSaveWhileClean && !isDirty),
    [isValid, canSaveWhileClean, isDirty]
  );

  const validateField = useCallback(
    (name: string, currentVal: unknown) => {
      const fieldDef = fields.find((f) => f.name === name);

      if (!fieldDef) return null;

      return variableError(fieldDef, currentVal) ?? null;
    },
    [fields]
  );

  const handleFieldChange = useCallback(
    (name: string, newValue: unknown) => {
      const updated = {
        ...(values as Record<string, unknown>),
        [name]: newValue,
      } as typeof values;

      onDataChange?.(updated);

      if (errorsMap[name] == null) return;

      setErrorsMap((prev) => {
        const newError = validateField(name, newValue);

        return { ...prev, [name]: newError };
      });
    },
    [onDataChange, validateField, values, errorsMap]
  );

  const handleFieldBlur = useCallback(
    (name: string) => {
      const currentVal = values[name as keyof typeof values];

      const newError = validateField(name, currentVal);

      setErrorsMap((prev) =>
        prev[name] === newError ? prev : { ...prev, [name]: newError }
      );
    },
    [validateField, values]
  );

  /**
   * Checks every field, as leaving each one does, and shows each field's problem: a submit, by
   * Enter in a field or a click on Save, checks them, since Enter leaves no field.
   * @returns whether every field is valid
   */
  const validateAll = useCallback(() => {
    const checked = fields.reduce<Record<string, string | null>>((acc, f) => {
      acc[f.name] = validateField(f.name, values[f.name as keyof typeof values]);
      return acc;
    }, {});
    setErrorsMap((prev) => ({ ...prev, ...checked }));
    return Object.values(checked).every((e) => e === null);
  }, [fields, validateField, values]);

  const handleOpenedSectionsChange = useCallback(
    (newVal: string[]) => {
      setOpenedSections(newVal);
    },
    [setOpenedSections]
  );

  return {
    errorsMap,
    fieldsBySection,
    openedSections,
    isValid,
    isSubmitButtonDisabled,
    handleFieldChange,
    handleFieldBlur,
    handleOpenedSectionsChange,
    validateAll,
  };
}
