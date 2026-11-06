import type { JSX, ReactNode } from 'react';
import type { MantineSize } from '@mantine/core';
import type {
  ConvertToType,
  NamedVariable,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

import type { SWATCH_VARIANT_MAP } from '../../custom/CustomColorInput.tsx';

/** What a form adds to a model variable: React labels and content, Mantine's sizes, and its own checks. */
export type FormUi = {
  optionLabel: ReactNode;
  component: JSX.Element;
  swatchVariant: keyof typeof SWATCH_VARIANT_MAP;
  rightSectionWidth: MantineSize;
  checks: unknown;
};

/** A form's field: a model variable, or one with React labels and content. */
export type FormVariable = NamedVariable<FormUi>;

export type FormMessage =
  | { location?: 'top' | 'bottom'; success: string }
  | { location?: 'top' | 'bottom'; error: string }
  | { location?: 'top' | 'bottom'; warning: string };

export type ValuesFromFields<F extends readonly FormVariable[]> = {
  [P in F[number] as P['name']]: ConvertToType<P['type'], P['container']>;
};

export type Prettify<T> = {
  [K in keyof T]: T[K];
} & unknown;

type FormSubmitButtonOptions = {
  label?: string;
  icon?: string;
  color?: string;
};

export type FormSubmitButtonProps = {
  isLoading?: boolean;
  showSubmitButton: boolean;
  isSubmitButtonDisabled?: boolean;
  submitButtonOptions?: FormSubmitButtonOptions;
  dataTour?: string;
};

export interface CommonFormProps<F extends readonly FormVariable[]> {
  /** Flat array of all fields (FormVariable) */
  fields: F;

  /** Current values for each field, keyed by name */
  values: Prettify<ValuesFromFields<F>>;

  /** Form dirty state */
  isDirty?: boolean;

  /** Called whenever any field’s value changes */
  onDataChange?: (values: Prettify<ValuesFromFields<F>>) => void;

  /** Called on form submit */
  onSubmit?: (values: Prettify<ValuesFromFields<F>>) => void;

  /** Optional cancel callback */
  onCancel?: () => void;

  /** When true, show a loading spinner on the submit button */
  isLoading?: boolean;

  /** Display a message banner (error/warning/success) */
  message?: FormMessage;

  /** Customize submit button */
  submitButtonOptions?: FormSubmitButtonOptions;

  /** Render a custom submit button */
  renderSubmitButton?: (props: {
    SubmitButton: ReactNode;
    isValid: boolean;
    isDirty: boolean;
  }) => ReactNode;

  'data-tour'?: string;

  /** If true, all accordion sections start closed */
  sectionsDefaultClosed?: boolean;

  /** If true, the form can be submitted even if it is clean (no changes) */
  canSaveWhileClean?: boolean;

  withTypeHints?: boolean;
}
