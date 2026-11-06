/**
 * The appearance's values with the settings an edition has renamed or replaced since they were
 * saved: the Dagboards page's Show Tags, on or off, became Dagboard Tags, on as its chips
 * and off as hidden.
 */
export function migrateAppearance(
  values: Record<string, unknown>
): Record<string, unknown> {
  if (!('showDashboardCardTags' in values)) {
    return values;
  }
  const { showDashboardCardTags, ...rest } = values;
  return 'dashboardTags' in rest
    ? rest
    : {
        ...rest,
        dashboardTags: showDashboardCardTags === false ? 'hidden' : 'chips',
      };
}
