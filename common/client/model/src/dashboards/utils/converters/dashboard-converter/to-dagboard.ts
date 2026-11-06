import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import type { ValueMapJson } from '@microquant/contracts/shared/wire_types';

import type { DashboardWrapper } from '../../../types/DashboardWrapper.ts';
import type { SearchMetadataJson } from '../../../types/SearchMetadata.ts';
import type { WidgetRegistry } from '../../../widgets/WidgetRegistry.ts';
import { toWireTypesNamedValue } from '../wire-types-named-value-converter.ts';
import { toDagboardSettings } from './settings.ts';
import { toArcs, toNodes } from './to-dag.ts';
import { toInputWidgets, toTab } from './to-panels.ts';

/**
 * The dagboard to save for studio's model of it, with the search metadata saved beside it. The
 * parts studio kept as they were loaded go back in: the modals, the kept nodes, their arcs and
 * their default values.
 */
export function toDashboard(
  wrappedDashboard: DashboardWrapper,
  registry: WidgetRegistry
): {
  org: string;
  bucket: string;
  dashboardId: string;
  dashboard: DagboardJson;
  searchMetadata: SearchMetadataJson;
} {
  const {
    dashboard: {
      description,
      icon,
      tags,
      id: dashboardId,
      inputWidgetIds,
      mergeInputsWithParent,
      tabIds,
      org,
      bucket,
    },
    nodesById,
    edges,
    widgetValuesById,
    kept,
  } = wrappedDashboard;
  const defaultValues = toDefaultValues(widgetValuesById, kept);
  const inputWidgets = toInputWidgets(inputWidgetIds, nodesById, registry);
  const tabs = tabIds.map((id) => toTab(id, wrappedDashboard, registry));
  const arcs = toArcs(edges, nodesById, kept);
  const nodes = toNodes(nodesById, kept);
  const dashboard: DagboardJson = {
    dag: { arcs, nodes, outputSlotAliases: wrappedDashboard.nodeAliases },
    tabs,
    modals: kept?.modals,
    inputPanel: { inputWidgets, mergeInputsWithParent },
    defaultValues,
    subdagboardSelector:
      wrappedDashboard.dashboard.settings.subdagboardSelector,
    settings: toDagboardSettings(wrappedDashboard.dashboard.settings),
  };
  const searchMetadata: SearchMetadataJson = {
    singleValue: { description, icon },
    multiValue: { tags: { items: tags } },
  };

  return { org, bucket, dashboardId, dashboard, searchMetadata };
}

/** The kept default values, then each widget's values as studio holds them, by widget id. */
function toDefaultValues(
  widgetValuesById: DashboardWrapper['widgetValuesById'],
  kept: DashboardWrapper['kept']
): Record<string, ValueMapJson> {
  return Object.entries(widgetValuesById).reduce(
    (m: Record<string, ValueMapJson>, [id, values]) => {
      m[id] = { items: values.map(toWireTypesNamedValue) };
      return m;
    },
    { ...kept?.defaultValues }
  );
}
