import { t } from '@microquant/model/core/i18n/locale';
import {
  Code,
  errorInfoOfRejection,
  statusOfRejection,
  type DagboardRepository,
} from '@microquant/api-core';
import { dagboardNameProblem } from '@microquant/contracts/bundles';
import {
  READ_ONLY_SOURCE,
  SOURCES_ERROR_DOMAIN,
} from '@microquant/contracts/sources';
import { notifyError } from '@microquant/ui-kit/core/utils/notification-utils.tsx';

import {
  isStorageFull,
  rejectionMessage,
  storageFullMessage,
} from '../../../core/backend/errors.ts';
import { rpcCodeFromResponse } from '../../../core/utils/rpc-utils.ts';
import { DagboardChangedElsewhere } from '../../hooks/useDashboardSaver.ts';

/**
 * Why `value` can't name a dagboard, or null where it can: the rule every save of a
 * dagboard checks (@microquant/contracts/bundles' dagboardNameProblem), with the
 * app's translated messages. It's checked as it's saved, without the spaces around it.
 */
export function dagboardNameError(value: string): string | null {
  switch (dagboardNameProblem(value.trim())) {
    case 'short':
      return t('Name must have at least 2 letters');
    case 'underscore':
      return t('Name must not start with underscore');
    case 'character':
      return t('Name can\'t contain any of these: / \\ : * ? " < > |');
    case 'period':
      return t("Name can't start or end with a period");
    case 'device':
      return t("Name can't be one Windows keeps for devices, such as CON or NUL");
    case 'long':
      return t('Name is too long');
    // A trimmed name has no spaces at its ends
    case 'spaces':
    case undefined:
      return null;
  }
}

/**
 * Tells the user why a save failed, from what `DagboardRepository.put` rejected with. The server's
 * object store refuses a bucket or org the user can't write with PERMISSION_DENIED; NOT_FOUND is
 * the code this message was first written for. A backend with sources side by side refuses a save
 * to a read-only source with READ_ONLY_SOURCE, whose message names the source and says to save a
 * copy. A browser with no storage left for the site refuses it too, and the user is told what frees
 * some.
 */
export async function notifySaveFailure(reason: unknown) {
  // The banner over the dagboard asks the user what to do
  if (reason instanceof DagboardChangedElsewhere) {
    notifyError(
      t("The dagboard wasn't saved"),
      t(
        'It changed elsewhere since you opened it. Load the saved dagboard, or keep your changes and save again, from the banner over it.'
      )
    );
    return;
  }
  if (await isStorageFull(reason)) {
    notifyError(t("Couldn't save the dagboard"), storageFullMessage());
    return;
  }
  const info = await errorInfoOfRejection(reason);
  if (
    info?.domain === SOURCES_ERROR_DOMAIN &&
    info.reason === READ_ONLY_SOURCE
  ) {
    notifyError(
      t("The dagboard's source is read-only"),
      await rejectionMessage(reason)
    );
    return;
  }
  const [rpcCode] = await rpcCodeFromResponse(reason);
  if (rpcCode === 'PERMISSION_DENIED' || rpcCode === 'NOT_FOUND') {
    notifyError(
      t("Couldn't save the dagboard"),
      t('No permission to save in this bucket.')
    );
  } else {
    notifyError(t("Couldn't save the dagboard"), t('Try again.'));
  }
}

/** Whether the repository has a dagboard at `ref`: one it answers NOT_FOUND for, as the single-user edition's does, it hasn't. */
export async function hasDagboard(
  repository: DagboardRepository,
  ref: Parameters<DagboardRepository['get']>[0]
): Promise<boolean> {
  try {
    return (await repository.get(ref)).dagboard !== null;
  } catch (error) {
    if ((await statusOfRejection(error))?.code === Code.NOT_FOUND) {
      return false;
    }
    throw error;
  }
}
