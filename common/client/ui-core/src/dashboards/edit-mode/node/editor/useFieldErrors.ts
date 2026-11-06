// The node editor's field errors: each input's and each setting's, by its name, how each is
// checked, and whether any keeps Save disabled.
import { useCallback, useMemo, useState } from 'react';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { variableError } from '@microquant/model/dashboards/utils/variable-error';

import { errorsOfSyncedInputs } from '../node-edits.ts';
import { functionSettingError } from './function-settings.ts';

/** A tab's fields' errors, as the tab's fields take them. */
export interface FieldValidation {
  /** Each field's error, by its name: null for none. */
  errorsMap: Record<string, string | null>;
  onFieldValidationChange: (fieldName: string, error: string | null) => void;
  validateField: (field: NamedVariable, value: unknown) => string | null;
}

export interface FieldErrors {
  inputs: FieldValidation;
  settings: FieldValidation;
  /** Whether an input or a setting has an error. */
  hasErrors: boolean;
  /** Drops the errors of the inputs the brick's sync removed or changed from `before` to `after`. */
  syncInputs: (before: NamedVariable[], after: NamedVariable[]) => void;
}

// No error for any of the fields, by their names
const noErrors = (fields: { name: string }[]) =>
  Object.fromEntries(fields.map(({ name }) => [name, null])) as Record<
    string,
    string | null
  >;

// Sets one field's error in a map of them
const withError =
  (fieldName: string, error: string | null) =>
  (prev: Record<string, string | null>) => ({
    ...prev,
    [fieldName]: error,
  });

const hasAny = (errors: Record<string, string | null>) =>
  Object.values(errors).some((e) => e !== null);

/** The errors of `node`'s inputs and of the settings its Settings tab shows, none to start with. */
export function useFieldErrors(
  node: NodeType,
  tabSettings: NamedVariable[]
): FieldErrors {
  const [inputErrorsMap, setInputErrorsMap] = useState(() =>
    noErrors(node.inputs)
  );
  const [settingsErrorsMap, setSettingsErrorsMap] = useState(() =>
    noErrors(tabSettings)
  );

  const validateField = useCallback(
    (fieldDef: NamedVariable, rawValue: unknown) =>
      variableError(fieldDef, rawValue) ?? null,
    []
  );

  const validateSetting = useCallback(
    (fieldDef: NamedVariable, rawValue: unknown) =>
      (node.type == 'function'
        ? functionSettingError(fieldDef, rawValue)
        : variableError(fieldDef, rawValue)) ?? null,
    [node.type]
  );

  const handleInputValidationChange = useCallback(
    (fieldName: string, error: string | null) => {
      setInputErrorsMap(withError(fieldName, error));
    },
    []
  );

  const handleSettingsValidationChange = useCallback(
    (fieldName: string, error: string | null) => {
      setSettingsErrorsMap(withError(fieldName, error));
    },
    []
  );
  const hasInputErrors = useMemo(
    () => hasAny(inputErrorsMap),
    [inputErrorsMap]
  );
  const hasSettingsErrors = useMemo(
    () => hasAny(settingsErrorsMap),
    [settingsErrorsMap]
  );

  return {
    inputs: {
      errorsMap: inputErrorsMap,
      onFieldValidationChange: handleInputValidationChange,
      validateField,
    },
    settings: {
      errorsMap: settingsErrorsMap,
      onFieldValidationChange: handleSettingsValidationChange,
      validateField: validateSetting,
    },
    hasErrors: hasInputErrors || hasSettingsErrors,
    syncInputs: (before, after) => {
      setInputErrorsMap((errors) =>
        errorsOfSyncedInputs(errors, before, after)
      );
    },
  };
}
