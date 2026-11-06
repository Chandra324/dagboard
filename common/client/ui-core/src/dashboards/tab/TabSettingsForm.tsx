import { t } from '@microquant/model/core/i18n/locale';
import { UncontrolledCommonForm } from '../../core/common/CommonForm/UncontrolledCommonForm.tsx';

interface TabSettingsFormProps {
  onSave: (name: string) => void;
  name: string;
}

/**
 * A tab's name is its only label in the tab bar, so it can't be empty or blank. Any
 * length past that is fine: tabs are often short, such as "Q1".
 * @returns the problem with the name, or undefined when it's valid
 */
export function tabNameError(value: string | null | undefined) {
  return value?.trim() ? undefined : t('Name is required');
}

export function TabSettingsForm({ onSave, name }: TabSettingsFormProps) {
  return (
    <UncontrolledCommonForm
      initialValues={{ name }}
      onSubmit={({ name }) => onSave(name!.trim())}
      fields={
        [
          {
            type: 'str',
            container: 'scalar',
            name: 'name',
            label: t('Name'),
            required: true,
            isValid: (value: string | null) => tabNameError(value),
          },
        ] as const
      }
    />
  );
}
