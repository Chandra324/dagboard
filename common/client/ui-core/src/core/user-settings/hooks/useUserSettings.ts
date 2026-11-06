import type { UserSettingsJson } from '@microquant/contracts/shared/settings';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';
import { useScope } from '../../tenant/TenantProvider.tsx';
import type { UserSettings } from '../../types/UserSettings.ts';
import { fromUserSettings } from './converters/user-settings-converter.ts';

export const DEFAULT_USER_SETTINGS: UserSettingsJson = {
  siteAppearance: {
    backgroundImage: '',
    colors: [],
    colorScheme: '',
    customCss: '',
    opacity: 0,
    primaryColor: 'blue',
    shade: 0,
    landingShowHeroSection: true,
    landingShowMainActionsSection: true,
    displayKeyboardShortcuts: false,
    styles: {
      dagboardSection: { grouping: 'none' },
    },
  },
  favourites: [],
  theme: 'light',
  language: 'en',
};

// the following 2 lines are used for strict type inference, not providing a select, the result will be UserSettings
export function useUserSettings(): UseQueryResult<UserSettings, Error>;
export function useUserSettings<T>(
  select: (data: UserSettings) => T
): UseQueryResult<T, Error>;

export function useUserSettings<T>(select?: (data: UserSettings) => T) {
  const { rootOrg, privateBucket } = useScope();
  const { settingsRepository } = useBackend();
  return useQuery<UserSettings, Error, T, string[]>({
    queryKey: ['user-settings'],
    queryFn: async (): Promise<UserSettings> => {
      try {
        const userSettings = await settingsRepository.getUserSettings(
          rootOrg,
          privateBucket
        );
        // None yet, as in a new workspace
        return fromUserSettings(userSettings ?? DEFAULT_USER_SETTINGS);
      } catch (err) {
        console.error('failed to retrieve user settings', err);
        return fromUserSettings(DEFAULT_USER_SETTINGS);
      }
    },
    // Another tab may have saved them since: each change here starts from the stored ones,
    // and they're read again whenever the page comes back to the front
    refetchOnWindowFocus: 'always',
    meta: {
      persist: true,
    },
    select: select,
  });
}
