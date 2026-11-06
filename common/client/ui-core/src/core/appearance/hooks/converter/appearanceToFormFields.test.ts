// The appearance editor's fields show the settings' text in the chosen language, but the names of
// the options that name themselves, such as fonts.
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
} from '@microquant/model/core/i18n/locale';
import { afterEach, expect, it } from 'vitest';

import type { FormFieldConfig } from '../../Appearance.types.ts';
import { appearanceToFormFields } from './appearanceToFormFields.ts';

addLanguage('de', async () => ({
  catalog: {
    'Font': 'Schriftart',
    'Fonts': 'Schriften',
    'Normal Text': 'Fließtext',
    'System Default': 'Systemstandard',
    'Geist': 'Nicht übersetzen',
  },
}));

afterEach(() => chooseLocale(ENGLISH));

const FONT: FormFieldConfig = {
  name: 'fontFamily',
  label: 'Font',
  section: 'Fonts',
  group: 'Normal Text',
  type: 'str',
  container: 'scalar',
  validation: undefined,
  defaultValue: 'Geist, sans-serif',
  options: [
    { label: 'Geist', value: 'Geist, sans-serif' },
    { label: 'System Default', value: '-apple-system, sans-serif' },
  ],
  template: { 'theme.fontFamily': '$val' },
};

it("shows the settings' text in the chosen language, and a font's own name as it is", async () => {
  await chooseLocale({ language: 'de', formats: null, timeZone: null });

  const [field] = appearanceToFormFields([FONT]);

  expect(field).toMatchObject({
    label: 'Schriftart',
    section: 'Schriften',
    group: 'Fließtext',
    options: [
      { label: 'Geist', value: 'Geist, sans-serif' },
      { label: 'Systemstandard', value: '-apple-system, sans-serif' },
    ],
  });
});

it("keeps the settings' English in English", () => {
  const [field] = appearanceToFormFields([FONT]);

  expect(field).toMatchObject({ label: 'Font', section: 'Fonts', group: 'Normal Text' });
});
