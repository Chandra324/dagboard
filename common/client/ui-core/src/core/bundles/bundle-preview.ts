// What the views of a bundle read from its preview: whether the workspace already has any of it,
// and the names of the settings it holds.
import type { BundlePreview } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

/** Whether the workspace already has something of the bundle's. */
export const hasExisting = (preview: BundlePreview) =>
  preview.dagboards.some(({ exists }) => exists) ||
  preview.functions.some(({ exists }) => exists) ||
  preview.data.some(({ exists }) => exists) ||
  preview.settings.some(({ exists }) => exists) ||
  (preview.widgets ?? []).some(({ exists }) => exists);

/** What the user's settings and the appearance are called, by their types. */
export const settingsName = (types: string[]) => {
  const user = types.includes('mq.settings.UserSettings');
  const appearance = types.includes('mq.settings.Appearance');
  if (user && appearance) return t('Settings and appearance');
  return user ? t('Settings') : t('Appearance');
};
