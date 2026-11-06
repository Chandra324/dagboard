import type { WidgetJson } from '@microquant/contracts/shared/dagboard';

import type { WidgetNodeType } from '../../types/DashboardWrapper.ts';
import {
  widgetKindOf,
  type WidgetRegistry,
} from '../../widgets/WidgetRegistry.ts';
import { jsonSettingsFromSettings } from '../wrapped-dashboard-utils.ts';

/**
 * Converts a widget node to the widget its panel saves.  A loaded widget keeps its template and custom CSS, and keeps
 * the jsonSettings it was loaded with while its subtype stays the same: see jsonSettingsFromSettings.  A widget the app
 * doesn't have has no config and no settings, so it keeps its jsonSettings as they were loaded.
 */
export function toWidget(
  id: number,
  node: WidgetNodeType,
  registry: WidgetRegistry
): WidgetJson {
  const { label, subType: widgetSubtype, settings } = node;
  const loaded = node.loaded?.widget;
  const config = registry.get(widgetKindOf(node), widgetSubtype)?.config;
  const loadedJsonSettings =
    loaded != undefined && loaded.widgetSubtype == widgetSubtype
      ? loaded.jsonSettings || {}
      : undefined;
  const jsonSettings = jsonSettingsFromSettings(
    config?.settings || [],
    settings,
    loadedJsonSettings
  );

  return {
    id,
    label,
    widgetSubtype,
    // The settings' values are the JSON the widget forms edit
    jsonSettings: jsonSettings as NonNullable<WidgetJson['jsonSettings']>,
    templateId: loaded?.templateId,
    customCss: loaded?.customCss,
  };
}
