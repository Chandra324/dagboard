import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';

export type FormFieldConfig = Omit<
  FormVariable,
  'isValid' | 'value' | 'onChange'
> & {
  validation: string | undefined;
  template: Record<string, string>;
};

/** The parts of the appearance that shared code reads: each setting's template keys start with one. */
export type AppearanceSection =
  | 'branding'
  | 'theme'
  | 'homepage'
  | 'dashboard-theme'
  | 'resolver';

/** What an edition shows where the appearance has no branding of its own. */
interface DefaultBranding {
  /** The logo's alternative text, when the appearance has no name. */
  name: string;
  /** The page title, when the appearance has no name. */
  title: string;
  /**
   * The edition's own logo for each color scheme, as a URL. The header shows it when the appearance
   * has no logo, and the assistant shows it next to its answers.
   */
  logo: { light: string; dark: string };
}

/** The appearance an edition supplies at the root, for when nothing is stored. */
export interface DefaultAppearance {
  /**
   * The settings: each one's field in the editor, its default value, and the template that turns its
   * value into the sections.
   */
  fields: FormFieldConfig[];
  branding: DefaultBranding;
}
