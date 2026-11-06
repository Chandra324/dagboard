// Start over's dialog, which start-over.tsx loads once the user picks it: once confirmed,
// the sample's bundle replaces the user's copy, with any change they made to it, saved or not: the
// page drops its unsaved changes, which the stored copy may not differ from, and reads the dagboard
// again, so it shows the sample as it ships.
import type { Backend } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';
import { rejectionMessage } from '@microquant/ui-core/core/backend/errors.ts';
import { openConfirmModal } from '@microquant/ui-kit/core/common/modals/useConfirmModal.tsx';
import { notifyError } from '@microquant/ui-kit/core/utils/notification-utils.tsx';
import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { importSample, type Sample } from './samples.ts';

/** Asks before starting `sample` over, and starts it over once confirmed. */
export function confirmStartOver(
  sample: Sample,
  { backend, queryClient, router, discardChanges }: { backend: Backend; queryClient: QueryClient; router: AnyRouter; discardChanges: () => void },
) {
  const startOver = async () => {
    try {
      await importSample(backend, queryClient, sample, 'replace');
      // The unsaved changes go too, which a failed import keeps; with none left, the page follows the stored sample
      discardChanges();
      // The page reads the dagboard again
      await router.invalidate();
    } catch (error) {
      notifyError(t("It didn't start over"), await rejectionMessage(error));
    }
  };
  openConfirmModal({
    title: t('Start {name} over?', { name: sample.id }),
    onConfirm: () => void startOver(),
    alert: { text: t('Your copy of this sample, with any change you made to it, is replaced with the sample.') },
    confirmBtn: { label: t('Start over'), icon: 'tabler:refresh' },
  });
}
