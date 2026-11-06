import type { ReactNode } from 'react';
import { Alert } from '@mantine/core';

import CustomIconWrapper from '../../../custom/CustomIcon.tsx';
import type { FormMessage } from '../CommonForm.types.ts';

export const FormAlertMessage = ({
  message,
}: {
  message: FormMessage;
}): ReactNode => {
  if (!message) return null;

  if ('error' in message) {
    return (
      <Alert
        color="red"
        icon={<CustomIconWrapper icon="tabler-database-exclamation" />}
      >
        {message.error}
      </Alert>
    );
  }

  if ('warning' in message) {
    return (
      <Alert
        color="orange"
        icon={<CustomIconWrapper icon="tabler-exclamation-circle" />}
      >
        {message.warning}
      </Alert>
    );
  }

  if ('success' in message) {
    return (
      <Alert
        color="green"
        icon={<CustomIconWrapper icon="tabler-circle-check" />}
      >
        {message.success}
      </Alert>
    );
  }

  return null;
};
