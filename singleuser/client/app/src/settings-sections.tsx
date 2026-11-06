// The app's sections of ui-core's Settings dialog, before the shared ones: Home,
// with the start page and what the home shows; AI, with the AI that dagboard.ai
// uses and the AI apps that use dagboard.ai; Account, where the build offers subscribers' sign-in;
// Privacy, with what the app sends and the switch for error reports; and
// Language, with the app's language, formats and time zone.
import { HOME_SETTINGS } from '@microquant/app-shell/home/HomeSettings.tsx';
import type { SettingsSection } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { ACCOUNT_SETTINGS } from './account/AccountSettings.tsx';
import { ACCOUNT } from './account/config.ts';
import { AI_SETTINGS } from './ai-settings.tsx';
import { LANGUAGE_SETTINGS } from './language-settings.tsx';
import { PRIVACY_SETTINGS } from './privacy-settings.tsx';

export const APP_SETTINGS_SECTIONS: SettingsSection[] = [
  HOME_SETTINGS,
  AI_SETTINGS,
  ...(ACCOUNT === null ? [] : [ACCOUNT_SETTINGS]),
  PRIVACY_SETTINGS,
  LANGUAGE_SETTINGS,
];
