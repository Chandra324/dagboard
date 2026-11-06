// The user's settings and the org's appearance.

import type { AppearanceJson, UserSettingsJson } from '@microquant/contracts/shared/settings';

export interface SettingsRepository {
  /** The user's own settings, kept in a bucket of the org. */
  getUserSettings(org: string, bucket: string): Promise<UserSettingsJson | null>;
  saveUserSettings(org: string, bucket: string, settings: UserSettingsJson): Promise<void>;
  /**
   * The org's appearance: the site's look, and its branding. Rejects with NOT_FOUND when none is
   * stored, so the edition's defaults apply.
   */
  getAppearance(org: string): Promise<AppearanceJson>;
  saveAppearance(org: string, appearance: AppearanceJson): Promise<void>;
  /** Deletes the org's appearance, so the defaults apply. */
  deleteAppearance(org: string): Promise<void>;
}
