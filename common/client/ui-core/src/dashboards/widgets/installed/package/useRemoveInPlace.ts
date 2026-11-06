// Remove for an installed package, which asks first in place, since a modal would open under the
// Settings dialog, and says why the removal failed. Confirming closes the question and clears
// that before it removes.
import { useState } from 'react';

import { rejectionMessage } from '../../../../core/backend/errors.ts';
import { useRemoveWidget } from '../installedWidgets.tsx';

/** Whether Remove is asking about the package `name`, and the removal once confirmed. */
export function useRemoveInPlace(name: string) {
  const { mutateAsync: remove, isPending } = useRemoveWidget();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState<string>();

  const confirm = () => {
    setConfirming(false);
    setFailed(undefined);
    remove(name).catch(async (error: unknown) =>
      setFailed(await rejectionMessage(error))
    );
  };

  return {
    removing: isPending,
    confirming,
    failed,
    ask: () => setConfirming(true),
    cancel: () => setConfirming(false),
    confirm,
  };
}
