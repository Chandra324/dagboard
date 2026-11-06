import { t } from '@microquant/model/core/i18n/locale';
import { Alert, type ButtonProps } from '@mantine/core';
import {
  openConfirmModal as mantineOpenConfirmModal,
  modals,
} from '@mantine/modals';

import CustomIcon from '../../custom/CustomIcon.tsx';
import { CANCEL_ICON } from '../../utils/constants.ts';

interface OpenModalProps {
  title?: string;
  /** The modal's id, its title by default */
  modalId?: string;
  onConfirm: () => void;
  onCancel?: () => void;
  /** When it closes, however it does: confirmed, cancelled, dismissed or closed by another. */
  onClose?: () => void;
  alert?: {
    title?: string;
    color?: string;
    text?: string;
    icon?: string;
  };
  confirmBtn?: {
    label?: string;
    color?: string;
    icon?: string;
    variant?: ButtonProps['variant'];
  };
  cancelBtn?: {
    label?: string;
    color?: string;
    icon?: string;
    variant?: ButtonProps['variant'];
  };
  /** Above another dialog it opens over, such as Settings */
  zIndex?: number;
}

export function openConfirmModal({
  title = t('Are you sure?'),
  modalId = title,
  onConfirm,
  onCancel,
  onClose,
  alert,
  confirmBtn,
  cancelBtn,
  zIndex,
}: OpenModalProps) {
  const {
    title: alertTitle = t("This can't be undone."),
    color: alertColor = 'orange',
    text: alertText = undefined,
    icon: alertIcon = 'tabler:exclamation-circle',
  } = alert || {};

  const {
    label: confirmLabel = t('Confirm'),
    color: confirmColor = 'orange',
    icon: confirmIcon = 'tabler:check',
    variant: confirmVariant = 'filled',
  } = confirmBtn || {};

  const {
    label: cancelLabel = t('Cancel'),
    color: cancelColor = 'gray',
    icon: cancelIcon = CANCEL_ICON,
    variant: cancelVariant = 'outline',
  } = cancelBtn || {};

  mantineOpenConfirmModal({
    title,
    modalId,
    onConfirm: () => {
      onConfirm();
      modals.close(modalId);
    },
    onCancel,
    onClose,
    closeOnConfirm: false,
    ...(zIndex !== undefined && { zIndex }),
    children: (
      <Alert
        title={alertTitle}
        color={alertColor}
        icon={<CustomIcon icon={alertIcon} />}
        mx="-md"
        radius="0"
      >
        {alertText}
      </Alert>
    ),
    labels: { confirm: confirmLabel, cancel: cancelLabel },
    confirmProps: {
      color: confirmColor,
      leftSection: <CustomIcon icon={confirmIcon} />,
      variant: confirmVariant,
    },
    cancelProps: {
      color: cancelColor,
      variant: cancelVariant,
      leftSection: <CustomIcon icon={cancelIcon} />,
    },
  });
}
