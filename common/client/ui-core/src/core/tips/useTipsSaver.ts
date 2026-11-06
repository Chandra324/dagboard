import { useCallback } from 'react';

import type { UserSettings } from '../types/UserSettings.ts';
import { useUserSettings } from '../user-settings/hooks/useUserSettings.ts';
import useUserSettingsSaver from '../user-settings/hooks/useUserSettingsSaver.ts';
import type { FIRST_APP } from './first-app.ts';
import { TIP_SETS, type TipSetId } from './tip-set-ids.ts';
import { useTipsStore } from './useTipsStore.ts';

/**
 * Saves a change to the tips' state over the user settings as they are now, read again first,
 * since another tab may have shown a set or changed another setting, and changed by the saves
 * asked for since.
 */
function useTipsSettingsChange(): (
  change: (settings: UserSettings) => UserSettings
) => Promise<void> {
  const { refetch } = useUserSettings();
  const { mutateAsync: saveUserSettings } = useUserSettingsSaver();
  return useCallback(
    async (change) => {
      await refetch();
      await saveUserSettings({ change });
    },
    [refetch, saveUserSettings]
  );
}

/** Records that `set`, or the first-app tutorial, was shown, so that it never shows again. */
export function useMarkTipsSeen(): (
  set: TipSetId | typeof FIRST_APP
) => Promise<void> {
  const change = useTipsSettingsChange();
  return useCallback(
    (set) =>
      change((settings) => ({
        ...settings,
        seenTips: [
          ...(settings.seenTips ?? []).filter((seen) => seen !== set),
          set,
        ],
      })),
    [change]
  );
}

/** "Don't show tips": no set shows again until "Show tips again". */
export function useTurnTipsOff(): () => Promise<void> {
  const change = useTipsSettingsChange();
  return useCallback(
    () => change((settings) => ({ ...settings, tipsOff: true })),
    [change]
  );
}

/** "Show tips again": every set shows again on its trigger, the page's own at once. */
function useShowTipsAgain(): () => Promise<void> {
  const change = useTipsSettingsChange();
  const resetShown = useTipsStore((state) => state.resetShown);
  return useCallback(async () => {
    await change(
      ({ seenTips: _seenTips, tipsOff: _tipsOff, ...settings }) => settings
    );
    resetShown();
  }, [change, resetShown]);
}

/** Whether tips are on: not turned off, and some set still to show. */
const tipsOn = ({ tipsOff, seenTips = [] }: UserSettings) =>
  !tipsOff && TIP_SETS.some((set) => !seenTips.includes(set));

/**
 * The menus' tips item: whether tips are on, as the user settings are cached now, which
 * each save changes at once, and what switches them, "Hide tips" or "Show tips again". Until the
 * settings have loaded, they're on, as for a new user, so that the item never shows every set
 * again by mistake.
 */
export function useTipsToggle(): { on: boolean; toggle: () => void } {
  const { data: on = true } = useUserSettings(tipsOn);
  const turnOff = useTurnTipsOff();
  const showAgain = useShowTipsAgain();
  const toggle = useCallback(() => {
    (on ? turnOff() : showAgain()).catch((error) =>
      console.error(
        on ? 'failed to turn the tips off' : 'failed to show the tips again',
        error
      )
    );
  }, [on, turnOff, showAgain]);
  return { on, toggle };
}
