import { useColorScheme } from '@mantine/hooks';

import type { ColorScheme } from '../../types/UserSettings.ts';
import { useUserSettings } from './useUserSettings.ts';

/**
 * The color scheme to show: the one the user picked, else the system's, as the browser reports it,
 * which it follows when the system switches.
 */
export function useAppliedColorScheme(): ColorScheme {
  // Read at once, so the first render already has it
  const systemColorScheme = useColorScheme(undefined, {
    getInitialValueInEffect: false,
  });
  const { data: chosenColorScheme } = useUserSettings((s) => s.colorScheme);
  return chosenColorScheme ?? systemColorScheme;
}
