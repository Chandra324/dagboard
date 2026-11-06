import type { DagboardJson } from '@microquant/contracts/shared/dagboard';

import type {
  Dashboard,
  DashboardWrapper,
  KeptDagboardParts,
} from '../../../types/DashboardWrapper.ts';
import type { SearchMetadataJson } from '../../../types/SearchMetadata.ts';
import type { WidgetRegistry } from '../../../widgets/WidgetRegistry.ts';
import { fromArcs, fromNodes, fromOutputSlotAliases } from './from-dag.ts';
import { fromDefaultValues, widgetOutputSpecs } from './from-default-values.ts';
import { fromPanels } from './from-panels.ts';
import { fromDagboardSettings } from './settings.ts';
import { showEachWidgetOnce } from './show-each-widget-once.ts';

/**
 * Studio's model of a loaded dagboard and its search metadata. The parts studio doesn't show or
 * edit go to `kept`, so that saving it with `toDashboard` writes them back as they were loaded.
 */
export function fromDashboard(
  org: string,
  bucket: string,
  pbDashboardId: string,
  pbDashboard: DagboardJson,
  searchMetadata: SearchMetadataJson,
  registry: WidgetRegistry
): DashboardWrapper {
  const kept: KeptDagboardParts = {
    modals: pbDashboard.modals || [],
    nodes: {},
    arcs: [],
    defaultValues: {},
  };
  const outputSpecsByNodeId = widgetOutputSpecs(pbDashboard.dag?.nodes);
  const { inputWidgetIds, tabIds, tabsById, outputPanelsById, entries } =
    fromPanels(pbDashboard);
  const nodesById = fromNodes(pbDashboard.dag?.nodes, entries, registry, kept);
  const edges = fromArcs(pbDashboard.dag?.arcs, kept);

  const dashboard: Dashboard = {
    id: pbDashboardId,
    description: searchMetadata?.singleValue?.description || '',
    icon: searchMetadata?.singleValue?.icon || 'tabler:layout-dashboard',
    tags: searchMetadata?.multiValue?.tags?.items || [],
    inputWidgetIds,
    mergeInputsWithParent: pbDashboard.inputPanel?.mergeInputsWithParent,
    tabIds,
    org,
    bucket,
    settings: {
      ...fromDagboardSettings(pbDashboard.settings),
      subdagboardSelector: pbDashboard.subdagboardSelector || [],
    },
  };
  const nodeAliases = fromOutputSlotAliases(
    pbDashboard.dag?.outputSlotAliases,
    nodesById
  );
  const widgetValuesById = fromDefaultValues(
    pbDashboard.defaultValues,
    outputSpecsByNodeId,
    nodesById,
    kept
  );

  showEachWidgetOnce(dashboard, tabsById, outputPanelsById, nodesById);

  return {
    dashboard,
    tabsById,
    outputPanelsById,
    nodesById,
    edges,
    nodeAliases,
    widgetValuesById,
    kept,
  };
}
