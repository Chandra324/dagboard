// The node editor's Settings tab: a field for each of the node's settings, with its error.
import { tText } from '@microquant/model/core/i18n/locale';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { FormField } from '../../../../core/common/CommonForm/components/FormField.tsx';

export function SettingsEditor({
  settingsConfig,
  settings,
  nodeIcon,
  nodeTitle,
  nodeToEdit,
  updateNode,
  errorsMap,
  onFieldValidationChange,
  validateField,
  translated = false,
}: {
  settingsConfig: NamedVariable[];
  settings: NamedVariable[];
  nodeToEdit: NodeType | undefined;
  nodeIcon: string | undefined;
  nodeTitle: string;
  updateNode: (node: NodeType) => void;
  errorsMap: Record<string, string | null>;
  onFieldValidationChange: (fieldName: string, error: string | null) => void;
  validateField: (fieldName: NamedVariable, value: unknown) => string | null;
  /**
   * Whether the settings' names, descriptions and options' labels show in the app's language, as a
   * built-in widget's do. Their names stay the settings' keys.
   */
  translated?: boolean;
}) {
  const shown = (text: string) => (translated ? tText(text) : text);
  const values = settings.reduce(
    (acc, curr) => {
      acc[curr.name] =
        curr.value ?? settingsConfig.find((s) => s.name === curr.name)?.value;
      return acc;
    },
    {} as Record<string, unknown>
  );

  // if field has info, merge icon into info
  const modifiedConfig: NamedVariable[] = settingsConfig.map((field) => {
    const label = shown(field.label || field.name);
    const info = field.info
      ? {
          ...field.info,
          ...(field.info.description !== undefined && {
            description: shown(field.info.description),
          }),
          icon: nodeIcon,
          title: nodeTitle,
          subtitle: label,
        }
      : undefined;

    return {
      ...field,
      label,
      ...(translated &&
        Array.isArray(field.options) && {
          options: field.options.map((option) =>
            typeof option === 'object' && option !== null && 'label' in option
              ? { ...option, label: shown(String(option.label)) }
              : option
          ),
        }),
      info,
    } as NamedVariable;
  });

  return modifiedConfig.map((field) => {
    return (
      <FormField
        key={field.name}
        field={field}
        value={values[field.name]}
        error={errorsMap[field.name]}
        onChange={(_, newValue) => {
          const updatedSettings = settings.map((setting) => {
            if (setting.name === field.name) {
              return { ...setting, value: newValue } as NamedVariable;
            }
            return setting;
          });
          updateNode({
            ...nodeToEdit!,
            settings: updatedSettings,
          });

          if (errorsMap[field.name] != null) {
            const error = validateField(field, newValue);
            onFieldValidationChange(field.name, error);
          }
        }}
        onBlur={() => {
          const error = validateField(field, values[field.name]);

          onFieldValidationChange(field.name, error);
        }}
      />
    );
  });
}
