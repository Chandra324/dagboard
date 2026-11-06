// The warning on the first save of a dagboard, which took the place of the export
// reminder's line: once a dagboard saves, a warning says, once in this browser,
// that the dagboards are kept only in it, with a link to Data, where the workspace is backed
// up. It stays until it's closed, and the link closes it too. The export reminder's state in the
// settings keeps when it showed, and bundles and the folder's sync leave that state with the
// browser. It's read again before each warning, since another tab may have shown it. No warning
// while the workspace is kept in a folder too, whose sync is a copy outside the
// browser, and whose notice says when changes stay in the browser alone.
import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useRef } from 'react';
import { Anchor } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { notifyWarning } from '@microquant/ui-kit/core/utils/notification-utils.tsx';
import { useQueryClient } from '@tanstack/react-query';

import { DAGBOARD_SAVE_KEY } from '../../dashboards/hooks/useDashboardSaver.ts';
import { useBackend } from '../backend/BackendProvider.tsx';
import { useUserSettings } from '../user-settings/hooks/useUserSettings.ts';
import { openSettings } from '../user-settings/openSettings.ts';
import { useExportReminderSaver } from './useExportReminderSaver.ts';

/** The warning's notification, which shows once at a time. */
const FIRST_SAVE_WARNING = 'first-save-warning';

/** Gives the warning after a dagboard's save succeeds, as the dagboard saver's key names it. */
export function FirstSaveWarning() {
  // ** global state ** //
  const queryClient = useQueryClient();
  const { storage } = useBackend();
  const { refetch: refetchSettings } = useUserSettings();
  const saveExportReminder = useExportReminderSaver();

  // ** local state ** //
  // Whether the tab has warned, or is finding out whether to
  const warned = useRef(false);

  // ** effects ** //
  useEffect(() => {
    const warnOnce = async () => {
      if (warned.current) return;
      warned.current = true;
      const { data: settings } = await refetchSettings();
      // Shown already, in this browser or another tab
      if (!settings || settings.exportReminder?.firstSaveWarning) return;
      // A status the port can't give counts as the browser's
      const status = await storage?.status().catch(() => undefined);
      if (status?.location === 'folder') {
        // Until it isn't kept there
        warned.current = false;
        return;
      }
      showWarning();
      await saveExportReminder({ firstSaveWarning: new Date().toISOString() });
    };
    return queryClient.getMutationCache().subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'success' &&
        event.mutation.options.mutationKey?.[0] === DAGBOARD_SAVE_KEY[0]
      ) {
        warnOnce().catch((error) =>
          console.error('failed to warn on the first save', error)
        );
      }
    });
  }, [queryClient, storage, refetchSettings, saveExportReminder]);

  return null;
}

function showWarning() {
  notifyWarning(
    t('Your dagboards are kept only in this browser'),
    <Anchor
      component="button"
      size="sm"
      onClick={() => {
        notifications.hide(FIRST_SAVE_WARNING);
        openSettings('storage');
      }}
    >
      {t('Back up in Storage')}
    </Anchor>,
    { id: FIRST_SAVE_WARNING, autoClose: false }
  );
}
