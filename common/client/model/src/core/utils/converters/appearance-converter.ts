import type { AppearanceJson } from '@microquant/contracts/shared/settings';

export const fromAppearance = (
  appearance: AppearanceJson
): Record<string, unknown> => {
  const {
    // until this property is actually used in the appearance form it will cause problems calculating the appearance's dirty state
    // displayKeyboardShortcuts,
    styles: other,
  } = appearance;

  return {
    // displayKeyboardShortcuts: displayKeyboardShortcuts ?? false,
    ...other,
  };
};

export const toAppearance = (
  values: Record<string, unknown>
): AppearanceJson => {
  const { ...rest } = values;

  return {
    // The values are the JSON the appearance form edits
    styles: {
      ...rest,
    } as NonNullable<AppearanceJson['styles']>,
  };
};
