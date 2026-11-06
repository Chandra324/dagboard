// A new dagboard's first tab and each tab added are named in the language chosen as they're made;
// the names are saved with the dagboard, so a later language leaves them as they are.
import { chooseLocale, ENGLISH, PSEUDO_LOCALE, addLanguage } from '@microquant/model/core/i18n/locale';
import { pseudoLocalize } from '@microquant/model/core/i18n/pseudo';
import fromDashboard from '@microquant/model/dashboards/utils/converters/dashboard-converter/dashboard-converter';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fakeBackend } from '../core/backend/fake-backend.ts';
import { defaultDashboard, defaultSearchMetadata } from './hooks/useDashboard.ts';
import { createDagboardStore } from './providers/DagboardProvider/DagboardProvider.tsx';
import { defaultWidgetRegistry } from './widgets/widgetRegistry.ts';

addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));

afterEach(() => chooseLocale(ENGLISH));

/** A new dagboard's store, as the dagboard's page opens it */
const newDagboard = () =>
  createDagboardStore(
    fromDashboard('local', 'mine', NEW_PAGE_ID, defaultDashboard(), defaultSearchMetadata, defaultWidgetRegistry),
    defaultWidgetRegistry,
    vi.fn(),
    true,
    false,
    [],
    vi.fn() as unknown as Parameters<typeof createDagboardStore>[6],
    fakeBackend().dagCompute
  );

/** The store's tabs' names, in order */
const tabNames = (store: ReturnType<typeof newDagboard>) => {
  const { dashboard, tabsById } = store.getState();
  return dashboard.tabIds.map((id) => tabsById[id]!.name);
};

describe("a new tab's name", () => {
  it('numbers the tabs in English', () => {
    const store = newDagboard();
    store.getState().createNewTab();
    expect(tabNames(store)).toEqual(['Tab 1', 'Tab 2']);
  });

  it('takes the first number no tab has', () => {
    const store = newDagboard();
    const second = store.getState().createNewTab();
    store.getState().createNewTab();
    store.getState().deleteTab(second);
    store.getState().createNewTab();
    expect(tabNames(store)).toEqual(['Tab 1', 'Tab 3', 'Tab 4']);
  });

  it('is in the language chosen, with no English word left in the pseudo-locale', async () => {
    await chooseLocale({ ...ENGLISH, language: PSEUDO_LOCALE });
    const store = newDagboard();
    store.getState().createNewTab();
    const names = tabNames(store);
    expect(names).toHaveLength(2);
    for (const name of names) {
      expect(name).toContain(pseudoLocalize('Tab'));
      expect(name).not.toMatch(/[A-Za-z]/);
    }
  });
});
