import { t } from '@microquant/model/core/i18n/locale';
import { create } from 'zustand';

import useOverlayStore from '../hooks/useOverlayStore.ts';
import type { FormFieldConfig } from './Appearance.types.ts';

/** Whether Settings' Appearance shows the editor, in place of its own settings. */
export const useAppearanceEditorStore = create<{ editing: boolean }>(() => ({
  editing: false,
}));

/**
 * Opens the Settings dialog at Appearance, with the appearance's editor open, as studio's Site
 * Settings does.
 */
export function openAppearanceEditor() {
  useAppearanceEditorStore.setState({ editing: true });
  useOverlayStore
    .getState()
    .setActiveOverlay({ type: 'settings', section: 'appearance' });
}

/**
 * What Settings' Appearance and the editor's path call the editor, from the settings it edits: with
 * the app's name and logos where the edition's appearance has them, as studio's has, else only its
 * look, as the single-user app's, whose branding is always its own.
 */
export function appearanceEditorWords(fields: FormFieldConfig[]): {
  label: string;
  description: string;
} {
  const branded = fields.some((field) =>
    Object.keys(field.template).some((key) => key.startsWith('branding.'))
  );
  return branded
    ? {
        label: t('Branding and colors'),
        description: t("The app's name, logo, colors, fonts and charts."),
      }
    : {
        label: t('Colors and fonts'),
        description: t("The app's colors, fonts, borders and charts."),
      };
}
