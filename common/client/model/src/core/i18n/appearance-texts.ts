// The text of an edition's appearance settings, which the appearance's editor shows translated:
// each setting's label, its section and group, and its options' labels. The settings keep it in
// English, as the data they are, and check:i18n collects it, as it does built-in widgets' settings.
// An option whose value starts with its label names itself, as a font does, and stays as it is.

/** The parts of an appearance setting that hold its text. */
export interface AppearanceSettingText {
  label?: string;
  section?: string;
  group?: string;
  options?: unknown;
}

/** Whether `option` names itself, as a font's does: its value starts with its label. */
export function namesItself(option: { label: unknown; value: unknown }): boolean {
  return typeof option.label === 'string' && typeof option.value === 'string' && option.value.startsWith(option.label);
}

/** The text of `setting` that the editor translates. */
export function appearanceTexts(setting: AppearanceSettingText): string[] {
  const options = Array.isArray(setting.options) ? setting.options : [];
  return [
    setting.label,
    setting.section,
    setting.group,
    ...options
      .filter((option): option is { label: string; value: unknown } => typeof option === 'object' && option !== null && typeof option.label === 'string')
      .filter((option) => !namesItself(option))
      .map((option) => option.label),
  ].filter((text): text is string => typeof text === 'string' && text !== '');
}
