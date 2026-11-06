import type {
  ArcJson,
  NodeJson,
  NodeLogEntryJson,
} from '@microquant/contracts/shared/dag';
import type {
  DagboardSettingsJson,
  InputWidgetJson,
  OutputPanelJson,
  SubdagboardSelectorJson,
  VisualizationWidgetJson,
} from '@microquant/contracts/shared/dagboard';
import type { ValueMapJson } from '@microquant/contracts/shared/wire_types';

import type { NamedVariable } from './LatestWidgetConfig.ts';

export interface DashboardWrapper {
  dashboard: Dashboard;
  tabsById: Record<string, Tab>;
  outputPanelsById: Record<string, OutputPanel>;
  nodesById: Record<number, NodeType>;
  edges: Edge[];
  widgetValuesById: Record<number, NamedVariable[]>;
  nodeAliases: Record<string, NodeSlot>;
  kept?: KeptDagboardParts;
}

/**
 * The parts of a dagboard that studio doesn't show or edit, kept as they were loaded so that saving doesn't drop them.
 */
export interface KeptDagboardParts {
  modals: OutputPanelJson[];
  /**
   * Passthrough nodes, and widget nodes that live only in a modal, in a viz widget's input panel or nowhere. A widget
   * whose type the app doesn't have is in nodesById, marked unknown.
   */
  nodes: Record<string, NodeJson>;
  /** The arcs from or to the kept nodes. */
  arcs: ArcJson[];
  /** The default values of widgets that aren't in nodesById. */
  defaultValues: Record<string, ValueMapJson>;
}

export type ReportModePaperSize =
  | 'A0'
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'A7'
  | 'LEGAL'
  | 'LETTER';

// Base paper dimensions in inches for portrait orientation.
// inches work well because chromedp uses inches
export const REPORT_PAPER_SIZES: Record<
  ReportModePaperSize,
  { w: number; h: number }
> = {
  // 'Half Letter': { w: 5.5, h: 8.5 },
  // Tabloid: { w: 11, h: 17 },
  A0: { w: 33.1, h: 46.8 },
  A1: { w: 23.4, h: 33.1 },
  A2: { w: 16.5, h: 23.4 },
  A3: { w: 11.7, h: 16.5 },
  A4: { w: 8.3, h: 11.7 },
  A5: { w: 5.8, h: 8.3 },
  A6: { w: 4.1, h: 5.8 },
  A7: { w: 2.9, h: 4.1 },
  LEGAL: { w: 8.5, h: 14 },
  LETTER: { w: 8.5, h: 11 },
} as const;

export const REPORT_ORIENTATIONS = ['Portrait', 'Landscape'] as const;

export type ReportModeOrientation = (typeof REPORT_ORIENTATIONS)[number];
export interface DashboardSettingsReport {
  orientation: ReportModeOrientation;
  paperSize: ReportModePaperSize;
  margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  header: {
    left: string;
    center: string;
    right: string;
  };
  footer: {
    left: string;
    center: string;
    right: string;
  };
}

/** The report settings of a dagboard that has none of its own. */
export const DEFAULT_REPORT_SETTINGS: DashboardSettingsReport = {
  orientation: 'Landscape',
  paperSize: 'A4',
  margins: { top: 0, right: 0, bottom: 0, left: 0 },
  header: { left: '', center: '', right: '' },
  footer: { left: '', center: '', right: '' },
};

export interface DashboardSettings {
  refreshOnInputChange: boolean;
  automaticRefreshTimeout: number;
  subdagboardSelector: SubdagboardSelectorJson[];
  hideRefreshButton: boolean;
  report: DashboardSettingsReport;
  /**
   * The settings as loaded, if the dagboard had any. Saving keeps what studio doesn't edit, such as the custom CSS
   * and the layout modes, and leaves the settings as they were if studio didn't change them.
   */
  loaded?: DagboardSettingsJson;
}

export interface Dashboard {
  id: string;
  description: string;
  icon: string;
  tags: string[];
  inputWidgetIds: number[];
  mergeInputsWithParent?: boolean;
  tabIds: string[];
  org: string;
  bucket: string;
  settings: DashboardSettings;
}

export interface Tab {
  name: string;
  description?: string;
  outputPanelIds: string[];
  inputWidgetIds: number[];
  mergeInputsWithParent?: boolean;
}

export interface OutputPanel {
  title: string;
  description?: string;
  collapsible: boolean;
  vizWidgetIds: number[];
  inputWidgetIds: number[];
  mergeInputsWithParent?: boolean;
}

export interface Layout {
  h: number;
  w: number;
  col: number;
  row: number;
  minH?: number;
  minW?: number;
}

export interface ScreenLayout {
  xs: Layout;
  sm: Layout;
  md: Layout;
  lg: Layout;
  xl: Layout;
  report: Layout;
}

export type ErrorValue = {
  code: string;
  msg: string;
  details?: Record<string, string>;
};

export type ErrorOrNamedVariableWithValues = {
  error?: ErrorValue;
  values: NamedVariable[];
  // what a function node wrote to stdout and stderr while it computed
  logs?: NodeLogEntryJson[];
};

export interface Edge {
  sourceNodeId: number;
  sourceVariableName: string;
  targetNodeId: number;
  targetVariableName: string;
}

export type InputWidgetLocation =
  | { level: 'dashboard' }
  | { level: 'output-panel'; outputPanelId: string }
  | { level: 'tab'; tabId: string };

type NodeInterface = {
  inputs: NamedVariable[];
  outputs: NamedVariable[];
  settings: NamedVariable[];
  type: string;
};
export interface FunctionNode extends NodeInterface {
  type: 'function';
  functionId: string;
  doc?: string;
}

interface WidgetNodeInterface extends NodeInterface {
  label: string;
  subType: string;
  /**
   * Set when the app has no widget of this subType. The node keeps the slots it was saved with and has no settings,
   * and saving keeps the widget as it was loaded.
   */
  unknown?: true;
}

export interface InputWidgetNode extends WidgetNodeInterface {
  type: 'inpWidget';
  location: InputWidgetLocation;
  /**
   * The widget as loaded, if it was. Saving keeps its template, custom CSS and the settings studio doesn't know.
   */
  loaded?: InputWidgetJson;
}

export interface VizWidgetNode extends WidgetNodeInterface {
  type: 'vizWidget';
  layouts: ScreenLayout;
  /**
   * The widget as loaded, if it was. Saving keeps its template, custom CSS, input panel, the settings studio doesn't
   * know and the layouts of custom layout modes, and leaves the layouts studio didn't change as they were.
   */
  loaded?: VisualizationWidgetJson;
}

export type NodeType = FunctionNode | WidgetNodeType;

export type WidgetNodeType = InputWidgetNode | VizWidgetNode;

export type NodeSlot = { nodeId: number; slotKey: string };
