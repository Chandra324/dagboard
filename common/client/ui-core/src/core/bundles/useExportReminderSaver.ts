import { useCallback } from 'react';

import type { ExportReminderSettings } from '../types/UserSettings.ts';
import { useUserSettings } from '../user-settings/hooks/useUserSettings.ts';
import useUserSettingsSaver from '../user-settings/hooks/useUserSettingsSaver.ts';

/**
 * Saves a change to the export reminder's state over the user settings as they are now, read again
 * first, since another tab may have exported or shown the first save's warning, and changed by
 * the saves asked for since.
 */
export function useExportReminderSaver(): (
  change: Partial<ExportReminderSettings>
) => Promise<void> {
  const { refetch } = useUserSettings();
  const { mutateAsync: saveUserSettings } = useUserSettingsSaver();
  return useCallback(
    async (change) => {
      await refetch();
      await saveUserSettings({
        change: (userSettings) => ({
          ...userSettings,
          exportReminder: { ...userSettings.exportReminder, ...change },
        }),
      });
    },
    [refetch, saveUserSettings]
  );
}
