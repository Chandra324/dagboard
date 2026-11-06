import { t } from '@microquant/model/core/i18n/locale';
import { useCallback } from 'react';
import { notifyError } from '@microquant/ui-kit/core/utils/notification-utils.tsx';

import type useAppRouter from '../../core/hooks/useAppRouter.tsx';
import useFunctionDeleter from './useFunctionDeleter.ts';

/** Deletes the brick `functionId`, and then goes to the home page, or says why it couldn't. */
export function useBrickDelete(
  functionId: string,
  navigateTo: ReturnType<typeof useAppRouter>['push']
) {
  const { mutateAsync: deleteFunction, isPending: isDeleting } =
    useFunctionDeleter();
  const remove = useCallback(() => {
    deleteFunction({ functionId })
      .then(() => {
        navigateTo('/');
      })
      .catch((errResponse) => {
        // like "invalid syntax (<string>, line 3)"
        const msg = errResponse.error.message;
        notifyError(t("Couldn't delete the brick"), msg);
      });
  }, [deleteFunction, functionId, navigateTo]);
  return { remove, isDeleting };
}
