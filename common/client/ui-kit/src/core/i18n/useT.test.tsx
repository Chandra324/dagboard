// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { useLocaleChoice, useT } from './useT.ts';

addLanguage('it', async () => ({ catalog: { 'Save {name}': 'Salva {name}' } }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  await act(() => chooseLocale(ENGLISH));
});

function Save() {
  const t = useT();
  const { language } = useLocaleChoice();
  return <button lang={language}>{t('Save {name}', { name: 'Prices' })}</button>;
}

it('renders the text again in the language chosen', async () => {
  const element = document.createElement('div');
  const root = createRoot(element);
  await act(() => root.render(<Save />));
  const button = () => element.querySelector('button')!;
  expect(button().textContent).toBe('Save Prices');
  await act(() => chooseLocale({ language: 'it', formats: null, timeZone: null }));
  expect(button().textContent).toBe('Salva Prices');
  expect(button().getAttribute('lang')).toBe('it');
  act(() => root.unmount());
});
