import { t } from '@microquant/model/core/i18n/locale';
import type { ReactNode } from 'react';
import { Group } from '@mantine/core';

import CustomButton from '../../../custom/CustomButton.tsx';
import CustomIcon from '../../../custom/CustomIcon.tsx';
import { CANCEL_ICON } from '../../../utils/constants.ts';
import type { FormSubmitButtonProps } from '../CommonForm.types.ts';
import { FormSubmitButton } from './FormSubmitButton.tsx';

interface FormSubmitSectionProps {
  isValid: boolean;
  isDirty: boolean;
  onCancel?: () => void;
  renderSubmitButton?: (props: {
    SubmitButton: ReactNode;
    isValid: boolean;
    isDirty: boolean;
  }) => ReactNode;
  submitButtonProps: FormSubmitButtonProps;
}

export function FormSubmitSection({
  isValid,
  isDirty,
  submitButtonProps,
  onCancel,
  renderSubmitButton,
}: FormSubmitSectionProps) {
  if (renderSubmitButton) {
    return (
      <>
        {renderSubmitButton({
          SubmitButton: <FormSubmitButton {...submitButtonProps} />,
          isValid,
          isDirty,
        })}
      </>
    );
  }

  if (onCancel) {
    return (
      <Group justify="flex-end">
        <CustomButton
          color="gray"
          leftSection={<CustomIcon icon={CANCEL_ICON} />}
          variant="outline"
          onClick={onCancel}
        >
          {t('Cancel')}
        </CustomButton>
        <FormSubmitButton {...submitButtonProps} />
      </Group>
    );
  }
  return (
    <Group justify="right">
      <FormSubmitButton {...submitButtonProps} />
    </Group>
  );
}
