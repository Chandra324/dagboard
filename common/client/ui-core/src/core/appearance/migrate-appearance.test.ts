import { expect, test } from 'vitest';

import { migrateAppearance } from './migrate-appearance.ts';

test('turns Show Tags into Dagboard Tags: on as the chips, off as hidden', () => {
  expect(
    migrateAppearance({ showDashboardCardTags: true, fontSize: 14 })
  ).toEqual({ dashboardTags: 'chips', fontSize: 14 });
  expect(migrateAppearance({ showDashboardCardTags: false })).toEqual({
    dashboardTags: 'hidden',
  });
});

test('keeps Dagboard Tags where the values have it, and values without Show Tags as they are', () => {
  expect(
    migrateAppearance({
      showDashboardCardTags: false,
      dashboardTags: 'grouped',
    })
  ).toEqual({ dashboardTags: 'grouped' });
  const values = { dashboardTags: 'grouped' };
  expect(migrateAppearance(values)).toBe(values);
  expect(migrateAppearance({})).toEqual({});
});
