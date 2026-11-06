import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import type { CustomComboboxItem } from '@microquant/ui-kit/core/custom/CustomMultiSelect.tsx';
import { uniqWith } from 'lodash-es';

type Options = FormVariable['options'];

const sameValue = (a: CustomComboboxItem, b: CustomComboboxItem) =>
  a.value === b.value;

const asOption = (value: string): CustomComboboxItem => ({ value, label: value });

/**
 * A select's options: the field's own, then its value when they don't list it, so that a value
 * the options no longer offer still shows. Each value is listed once, and empty entries are left
 * out.
 */
export function selectOptions(
  options: Options,
  value: string | null | undefined
): CustomComboboxItem[] {
  const listed = [
    ...((options as CustomComboboxItem[]) ?? []),
    value && asOption(value),
  ];
  return uniqWith(listed.filter(Boolean) as CustomComboboxItem[], sameValue);
}

/** A multi-select's options: the field's own, then each of its values that they don't list. */
export function multiSelectOptions(
  options: Options,
  values: readonly string[]
): CustomComboboxItem[] {
  return uniqWith(
    [...(options ?? []), ...values.map(asOption)] as CustomComboboxItem[],
    sameValue
  );
}

/** A number multi-select's options: the field's numbers, then each of its values that they don't list. */
export function numberMultiSelectOptions(
  options: Options,
  values: readonly number[]
): number[] {
  return uniqWith(
    [...((options ?? []) as unknown as number[]), ...values],
    (a, b) => a === b
  );
}

/**
 * Whether a select keeps its value when its option is clicked again. A field's own
 * `allowDeselect` decides; without it, a field with a default value may be cleared, and one
 * without may not.
 */
export function preventsDeselect(
  field: Pick<FormVariable, 'allowDeselect' | 'defaultValue'>
): boolean {
  if (field.allowDeselect !== undefined) {
    return !field.allowDeselect;
  }
  return field.defaultValue === undefined;
}
