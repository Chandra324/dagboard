// Start over, in the ⋯ of a sample's dagboard. A sample's dagboard is one in the workspace
// that has the sample tag and a sample's id, so a dagboard of the user's own has no Start over. The
// samples' index is read only for such a dagboard, and the dialog's code (start-over-dialog.ts)
// loads only once the user picks it.
import { t } from '@microquant/model/core/i18n/locale';
import { useBackend } from '@microquant/ui-core/core/backend/BackendProvider.tsx';
import type { ButtonMenuItem, OpenDagboard } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { SAMPLE_TAG, samplesQueryOptions } from './samples.ts';
import { APP_SCOPE } from './scope.ts';

const NO_ITEMS: ButtonMenuItem[] = [];

/** The ⋯'s Start over for the open dagboard when it's a sample's, else nothing. */
export function useStartOver(dagboard: OpenDagboard | undefined): ButtonMenuItem[] {
  const backend = useBackend();
  const queryClient = useQueryClient();
  const router = useRouter();
  const tagged =
    dagboard !== undefined && dagboard.org === APP_SCOPE.org && dagboard.bucket === APP_SCOPE.privateBucket && dagboard.tags.includes(SAMPLE_TAG);
  const samples = useQuery({ ...samplesQueryOptions, enabled: tagged });
  const sample = tagged ? samples.data?.find(({ id }) => id === dagboard.id) : undefined;
  if (sample === undefined) {
    return NO_ITEMS;
  }
  return [
    {
      type: 'button',
      title: t('Start over'),
      description: t('Back to the sample as it ships'),
      icon: 'tabler:refresh',
      disabled: false,
      tourId: 'dagboard-more-start-over',
      onClick: () => void import('./start-over-dialog.ts').then(({ confirmStartOver }) => confirmStartOver(sample, { backend, queryClient, router, discardChanges: dagboard!.discardChanges })),
    },
  ];
}
