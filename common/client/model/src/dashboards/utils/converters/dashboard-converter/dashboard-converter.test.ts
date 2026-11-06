import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import catalog from '@microquant/contracts/ai/widget-catalog.json';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import { omit } from 'lodash-es';
import { describe, expect, test } from 'vitest';

import type {
  DashboardWrapper,
  FunctionNode,
  InputWidgetNode,
  VizWidgetNode,
} from '../../../types/DashboardWrapper.ts';
import type {
  NamedVariable,
  WidgetConfig,
} from '../../../types/LatestWidgetConfig.ts';
import type { SearchMetadataJson } from '../../../types/SearchMetadata.ts';
import { createWidgetRegistry } from '../../../widgets/WidgetRegistry.ts';
import { settingsFromConfig } from '../../wrapped-dashboard-utils.ts';
import { toDag } from '../dag.converter.ts';
import fromDashboard, { toDashboard } from './dashboard-converter.ts';
import keptParts from './mocks/lossless/kept-parts.json';
import settingsAndLayouts from './mocks/lossless/settings-and-layouts.json';
import unknownWidgets from './mocks/lossless/unknown-widgets.json';
import { getMockMMDagboardDagboard } from './mocks/market-movers/getMockMMDagboardDagboard.ts';
import { getMockMMDashboardWrapper } from './mocks/market-movers/getMockMMDashboardWrapper.ts';

const ORG = 'test';
const BUCKET = 'mq';
const DB_ID = 'Market Movers';
// The default widgets' configs, from the widget catalogue generated from them, since model can't import
// @microquant/widgets, which builds on it. The catalogue adds each slot's dataType, which a config doesn't have.
const REGISTRY = createWidgetRegistry(
  catalog.widgets.map(({ inputs, outputs, ...config }) => ({
    config: {
      ...config,
      inputs: inputs.map(({ dataType: _, ...slot }) => slot),
      outputs: outputs.map(({ dataType: _, ...slot }) => slot),
    } as unknown as WidgetConfig,
  }))
);
const SEARCH_METADATA: SearchMetadataJson = {
  singleValue: { description: '', icon: 'typcn:chart-line' },
  multiValue: { tags: { items: [] } },
};

describe('toDashboard', () => {
  const wrapper = getMockMMDashboardWrapper(DB_ID);

  test('maps top-level props', () => {
    const { org, bucket, dashboardId } = toDashboard(wrapper, REGISTRY);
    expect(org).toBe(ORG);
    expect(bucket).toBe(BUCKET);
    expect(dashboardId).toBe(wrapper.dashboard.id);
  });

  test('builds searchMetadata correctly', () => {
    const { searchMetadata } = toDashboard(wrapper, REGISTRY);
    expect(searchMetadata).toEqual(SEARCH_METADATA);
  });

  test('converts dag and nodes', () => {
    const { dashboard } = toDashboard(wrapper, REGISTRY);
    // should have the same number of arcs as the pb‐mock
    const pb = getMockMMDagboardDagboard() as unknown as DagboardJson;
    expect(dashboard.dag!.arcs).toHaveLength(pb.dag!.arcs!.length);

    // spot‐check that one node made it through
    expect(dashboard.dag!.nodes).toHaveProperty('1');
    // and that it has inputs & outputs
    const node4 = dashboard.dag!.nodes!['1'];
    expect(node4!.widget!.inputs).toHaveLength(1);
    expect(node4!.widget!.outputs).toHaveLength(1);
  });

  test('converts tabs and panels', () => {
    const { dashboard } = toDashboard(wrapper, REGISTRY);
    // wrapper.dashboard.tabIds has length 1
    expect(dashboard.tabs).toHaveLength(wrapper.dashboard.tabIds.length);

    const tab0 = dashboard.tabs![0];
    expect(tab0!.name).toBe(
      wrapper.tabsById[wrapper.dashboard.tabIds![0]!]!.name
    );

    // each output panel in the mock has vizWidgets
    expect(
      tab0!.outputPanels![0]!.visualizationWidgets!.length
    ).toBeGreaterThan(0);
  });

  test('collects defaultValues for input widgets', () => {
    const { dashboard } = toDashboard(wrapper, REGISTRY);
    // your mock has defaultValues for widgetId 6 and 7 and 10
    expect(Object.keys(dashboard.defaultValues!).sort()).toEqual([
      '1',
      '18',
      '6',
    ]);
  });
});

describe('fromDashboard', () => {
  const pb = getMockMMDagboardDagboard() as unknown as DagboardJson;

  test('reconstructs dashboard.id/org/bucket', () => {
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      pb,
      SEARCH_METADATA,
      REGISTRY
    );
    expect(wrapper.dashboard.id).toBe(DB_ID);
    expect(wrapper.dashboard.org).toBe(ORG);
    expect(wrapper.dashboard.bucket).toBe(BUCKET);
  });

  test('drops an empty alias, and one of a node that is gone', () => {
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      {
        ...pb,
        dag: {
          ...pb.dag,
          outputSlotAliases: {
            '': { nodeId: 23, slotKey: 'x' },
            gone: { nodeId: 999, slotKey: 'y' },
            prices: { nodeId: 22, slotKey: '' },
          },
        },
      } as DagboardJson,
      SEARCH_METADATA,
      REGISTRY
    );
    expect(wrapper.nodeAliases).toEqual({
      prices: { nodeId: 22, slotKey: '' },
    });
  });

  test('rebuilds edges from arcs', () => {
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      pb,
      SEARCH_METADATA,
      REGISTRY
    );
    // every arc in pb.dag.arcs should become one edge
    expect(wrapper.edges).toHaveLength(pb.dag!.arcs!.length);

    // spot‐check first one
    const firstArc = pb.dag!.arcs![0];
    expect(wrapper.edges[0]).toEqual({
      sourceNodeId: firstArc!.source!.nodeId!,
      sourceVariableName: firstArc!.source!.slotKey!,
      targetNodeId: firstArc!.target!.nodeId!,
      targetVariableName: firstArc!.target!.slotKey!,
    });
  });

  test('rebuilds nodesById correctly', () => {
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      pb,
      SEARCH_METADATA,
      REGISTRY
    );
    // function‐node 8 should be present
    expect(wrapper.nodesById[23]!.type).toBe('function');
    // widget‐node 4 should be present
    expect(wrapper.nodesById[6]!.type).toBe('vizWidget');
  });

  test('restores widgetValuesById for inputs', () => {
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      pb,
      SEARCH_METADATA,
      REGISTRY
    );
    // your mock has values for widget 6 and 7
    expect(wrapper.widgetValuesById[6]!.length).toBe(2);
  });

  test('rebuilds tabsById and outputPanelsById', () => {
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      pb,
      SEARCH_METADATA,
      REGISTRY
    );
    // there should be exactly one tab in the mock
    expect(Object.keys(wrapper.tabsById)).toHaveLength(1);
    // likewise one outputPanel
    expect(Object.keys(wrapper.outputPanelsById)).toHaveLength(1);
  });
});

describe('round-trip stability', () => {
  test('DagboardJson → DashboardWrapper → DagboardJson', () => {
    const originalPb = getMockMMDagboardDagboard() as unknown as DagboardJson;
    // 1) from PB to frontend wrapper
    const wrapper = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      originalPb,
      SEARCH_METADATA,
      REGISTRY
    );
    // 2) back down to PB
    const {
      dashboard: roundTrippedPb,
      org,
      bucket,
      dashboardId,
      searchMetadata,
    } = toDashboard(wrapper, REGISTRY);

    // core invariants:
    expect(org).toBe(ORG);
    expect(bucket).toBe(BUCKET);
    expect(dashboardId).toBe(DB_ID);
    expect(searchMetadata).toEqual(SEARCH_METADATA);

    // arcs ought to round‑trip exactly
    expect(roundTrippedPb.dag!.arcs).toEqual(originalPb.dag!.arcs);

    // every node ID & its widget/function spec should survive
    expect(Object.keys(roundTrippedPb.dag!.nodes!).sort()).toEqual(
      Object.keys(originalPb.dag!.nodes!).sort()
    );

    expect(roundTrippedPb.defaultValues).toEqual(originalPb.defaultValues);

    expect(normalise(roundTrippedPb)).toEqual(normalise(originalPb));
  });

  test('DashboardWrapper → DagboardJson → DashboardWrapper', () => {
    const originalWrapper = getMockMMDashboardWrapper(DB_ID);
    // 1) wrapper → PB
    const { dashboard: pb } = toDashboard(originalWrapper, REGISTRY);
    // 2) PB → wrapper2
    const wrapper2 = fromDashboard(
      ORG,
      BUCKET,
      DB_ID,
      pb,
      SEARCH_METADATA,
      REGISTRY
    );

    // identity props
    expect(wrapper2.dashboard.id).toBe(originalWrapper.dashboard.id);
    expect(wrapper2.dashboard.org).toBe(originalWrapper.dashboard.org);
    expect(wrapper2.dashboard.bucket).toBe(originalWrapper.dashboard.bucket);

    // edges should match
    expect(wrapper2.edges).toEqual(originalWrapper.edges);

    // tabs content (by value) should match even if keys differ
    const originalTabs = Object.values(originalWrapper.tabsById).map(
      (t) => t.name
    );
    const roundTabs = Object.values(wrapper2.tabsById).map((t) => t.name);
    expect(roundTabs).toEqual(originalTabs);

    // same for outputPanels.vizWidgetIds
    const originalVizIds = Object.values(originalWrapper.outputPanelsById).map(
      (o) => o.vizWidgetIds
    );
    const roundVizIds = Object.values(wrapper2.outputPanelsById).map(
      (o) => o.vizWidgetIds
    );
    expect(roundVizIds).toEqual(originalVizIds);

    // nodesById shape must survive
    expect(Object.keys(wrapper2.nodesById).sort()).toEqual(
      Object.keys(originalWrapper.nodesById).sort()
    );

    // widgetValuesById should match exactly
    expect(wrapper2.widgetValuesById).toEqual(originalWrapper.widgetValuesById);
  });
});

/**
 * The PutObject requests of the mq-init fixtures that both editions share, read at run time from their source of
 * truth in common/conformance/fixtures, so a checkout without the multi-user edition has them. mq-init's
 * own copy adds only enterprise-only fixtures, whose two dagboards are empty private boards.
 */
type PutObjectRequest = {
  objectId: string;
  object: { '@type': string };
  searchMetadata?: Record<string, SearchMetadataJson['singleValue']>;
  search_metadata?: Record<string, SearchMetadataJson['singleValue']>;
};
const MQ_INIT_FIXTURES = fileURLToPath(
  new URL('../../../../../../../conformance/fixtures', import.meta.url)
);
// Without the folder, as where model is synced on its own without common/conformance, the tests that use them are skipped
const MQ_INIT_REQUESTS: PutObjectRequest[] = existsSync(MQ_INIT_FIXTURES)
  ? readdirSync(MQ_INIT_FIXTURES)
      .filter((file) => file.endsWith('.PutObject.json'))
      .sort()
      .map((file) => JSON.parse(readFileSync(join(MQ_INIT_FIXTURES, file), 'utf8')))
  : [];

const MQ_INIT_DAGBOARDS = MQ_INIT_REQUESTS
  .filter((req) => req.object['@type'] == 'mq.dagboard.Dagboard')
  .map((req) => {
    const dagboard = omit(req.object, '@type');
    const searchMetadata = req.searchMetadata || req.search_metadata;
    return {
      name: req.objectId,
      dagboard: withoutUnknownFields(dagboard) as DagboardJson,
      searchMetadata:
        searchMetadata == undefined
          ? undefined
          : ({
              singleValue:
                searchMetadata.singleValue || searchMetadata.single_value,
              multiValue:
                searchMetadata.multiValue || searchMetadata.multi_value,
            } as SearchMetadataJson),
    };
  });

/**
 * The new fixtures: kept-parts uses the parts studio doesn't show (a modal, a passthrough node, a viz widget's input
 * panel, their widgets, arcs and default values, and the default values of a widget that no longer exists),
 * settings-and-layouts uses the dagboard settings (custom CSS, every layout mode, a report that sets only some of its
 * fields), descriptions, input panel merging, widget templates, custom CSS and settings studio doesn't know, and the
 * layouts of custom layout modes, and unknown-widgets uses widgets whose types the app doesn't have: an input in the
 * dagboard's input panel, one in an output panel's, and a visualization whose output feeds a known one.
 */
const NEW_DAGBOARDS = [
  { name: 'kept-parts', dagboard: keptParts as unknown as DagboardJson },
  {
    name: 'settings-and-layouts',
    dagboard: settingsAndLayouts as unknown as DagboardJson,
  },
  {
    name: 'unknown-widgets',
    dagboard: unknownWidgets as unknown as DagboardJson,
  },
];

function load(dagboard: DagboardJson): DashboardWrapper {
  return fromDashboard(ORG, BUCKET, DB_ID, dagboard, SEARCH_METADATA, REGISTRY);
}

function save(wrapper: DashboardWrapper): DagboardJson {
  return toDashboard(wrapper, REGISTRY).dashboard;
}

describe('lossless round trip', () => {
  test.each(NEW_DAGBOARDS)('$name', ({ dagboard }) => {
    expect(normalise(save(load(dagboard)))).toEqual(normalise(dagboard));
  });

  describe.skipIf(MQ_INIT_DAGBOARDS.length == 0)('mq-init fixtures', () => {
    test.each(MQ_INIT_DAGBOARDS)(
      '$name',
      ({ name, dagboard, searchMetadata }) => {
        const { dashboard } = toDashboard(
          fromDashboard(
            ORG,
            BUCKET,
            name,
            dagboard,
            searchMetadata ?? {},
            REGISTRY
          ),
          REGISTRY
        );
        expect(normalise(dashboard)).toEqual(
          normalise(withAddedOutputs(dagboard))
        );
      }
    );

    // a request without search metadata gets studio's default description and icon when saved
    test.each(MQ_INIT_DAGBOARDS.filter((d) => d.searchMetadata != undefined))(
      '$name keeps its search metadata',
      ({ name, dagboard, searchMetadata }) => {
        const { searchMetadata: savedSearchMetadata } = toDashboard(
          fromDashboard(ORG, BUCKET, name, dagboard, searchMetadata!, REGISTRY),
          REGISTRY
        );
        expect(savedSearchMetadata).toEqual(searchMetadata);
      }
    );

    test('LineChart Example stays in portrait', () => {
      const { dagboard } = MQ_INIT_DAGBOARDS.find(
        (d) => d.name == 'LineChart Example'
      )!;
      const wrapper = load(dagboard);
      expect(wrapper.dashboard.settings.report.orientation).toBe('Portrait');
      expect(save(wrapper).settings!.layoutModes!.report!.orientation).toBe(
        'PORTRAIT'
      );
    });
  });
});

describe('saving after changes', () => {
  const pb = settingsAndLayouts as unknown as DagboardJson;

  // refresh_milliseconds is an int32, so a brick's interval over 24.8 days made Save fail
  test("saves a brick's refresh interval in ms, and one over 24 days as 24 days", () => {
    const wrapper = getMockMMDashboardWrapper(DB_ID);
    const ids = Object.entries(wrapper.nodesById)
      .filter(([, node]) => node.type === 'function')
      .map(([id]) => parseInt(id));
    const refreshing = (id: number, seconds: number) => {
      const node = wrapper.nodesById[id] as FunctionNode;
      node.settings = [
        { name: 'refreshSeconds', type: 'int', container: 'scalar', value: seconds },
      ] as NamedVariable[];
    };
    refreshing(ids[0]!, 60);
    refreshing(ids[1]!, 3000000);
    const { dag } = toDashboard(wrapper, REGISTRY).dashboard;
    expect(dag!.nodes![ids[0]!]!.function!.refreshMilliseconds).toBe(60000);
    expect(dag!.nodes![ids[1]!]!.function!.refreshMilliseconds).toBe(
      24 * 24 * 3600 * 1000
    );
  });

  test('writes a changed report over the report as loaded', () => {
    const wrapper = load(pb);
    expect(wrapper.dashboard.settings.report).toEqual({
      orientation: 'Portrait',
      paperSize: 'LEGAL',
      margins: { top: 0.5, right: 0, bottom: 0, left: 0.25 },
      header: { left: '', center: 'Upper case report', right: '' },
      footer: { left: '', center: '', right: '' },
    });
    wrapper.dashboard.settings = {
      ...wrapper.dashboard.settings,
      report: {
        ...wrapper.dashboard.settings.report,
        orientation: 'Landscape',
      },
    };
    const { settings } = save(wrapper);
    expect(settings!.layoutModes!.report).toEqual({
      ...pb.settings!.layoutModes!.report,
      orientation: 'LANDSCAPE',
      margins: { top: 0.5, right: 0, bottom: 0, left: 0.25 },
      header: { left: '', center: 'Upper case report', right: '' },
      footer: { left: '', center: '', right: '' },
    });
    expect(settings!.customCss).toBe(pb.settings!.customCss);
    expect(settings!.layoutModes!.xsmall).toEqual(
      pb.settings!.layoutModes!.xsmall
    );
    expect(settings!.layoutModes!.customLayouts).toEqual(
      pb.settings!.layoutModes!.customLayouts
    );
  });

  test('writes Letter as LETTER, and reads it back', () => {
    const wrapper = load(pb);
    wrapper.dashboard.settings = {
      ...wrapper.dashboard.settings,
      report: { ...wrapper.dashboard.settings.report, paperSize: 'LETTER' },
    };
    const saved = save(wrapper);
    expect(saved.settings!.layoutModes!.report!.size).toBe('LETTER');
    expect(load(saved).dashboard.settings.report.paperSize).toBe('LETTER');
  });

  test('leaves out the settings of a dagboard that had none until they change', () => {
    const pbWithoutSettings = keptParts as unknown as DagboardJson;
    const wrapper = load(pbWithoutSettings);
    expect(wrapper.dashboard.settings.refreshOnInputChange).toBe(true);
    expect(save(wrapper).settings).toBeUndefined();

    wrapper.dashboard.settings = {
      ...wrapper.dashboard.settings,
      hideRefreshButton: true,
    };
    expect(save(wrapper).settings).toEqual({
      refreshOnInputChange: true,
      automaticRefreshTimeout: 0,
      hideRefreshButton: true,
      layoutModes: undefined,
    });
  });

  test('writes only the widget layouts that changed', () => {
    const wrapper = load(pb);
    const node = wrapper.nodesById[3] as VizWidgetNode;
    wrapper.nodesById[3] = {
      ...node,
      layouts: { ...node.layouts, lg: { ...node.layouts.lg, w: 12 } },
    };
    const layouts =
      save(wrapper).tabs![0]!.outputPanels![0]!.visualizationWidgets![0]!
        .layoutByLayoutmode!;
    const loadedLayouts =
      pb.tabs![0]!.outputPanels![0]!.visualizationWidgets![0]!
        .layoutByLayoutmode!;
    expect(layouts).toEqual({
      ...loadedLayouts,
      4: { ...loadedLayouts['4'], width: 12 },
    });
    expect(layouts).not.toHaveProperty('6');
  });

  test('writes only the widget settings that changed', () => {
    const wrapper = load(pb);
    const node = wrapper.nodesById[3] as VizWidgetNode;
    wrapper.nodesById[3] = {
      ...node,
      settings: node.settings.map((s) =>
        s.name == 'CSS' ? ({ ...s, value: 'color: red;' } as NamedVariable) : s
      ),
    };
    const [changed, unchanged] =
      save(wrapper).tabs![0]!.outputPanels![0]!.visualizationWidgets!;
    expect(changed!.widget!.jsonSettings).toEqual({
      Highlight: true,
      CSS: 'color: red;',
    });
    expect(unchanged!.widget!.jsonSettings).toEqual({});
  });

  test('starts from the config settings when a widget changes subtype', () => {
    const wrapper = load(pb);
    const floatOutput = REGISTRY.get('visualization', 'Float Output')!.config;
    wrapper.nodesById[3] = {
      ...(wrapper.nodesById[3] as VizWidgetNode),
      subType: floatOutput.subType,
      settings: settingsFromConfig(floatOutput.settings),
    };
    const { widget } =
      save(wrapper).tabs![0]!.outputPanels![0]!.visualizationWidgets![0]!;
    expect(Object.keys(widget!.jsonSettings!).sort()).toEqual(
      floatOutput.settings.map((s) => s.name).sort()
    );
    expect(widget!.templateId).toBe('text-output-template');
    expect(widget!.customCss).toBe('.text-output { font-weight: bold; }');
  });

  test('saves the kept arcs only while the nodes at both ends exist', () => {
    const wrapper = load(keptParts as unknown as DagboardJson);
    expect(Object.keys(wrapper.nodesById).sort()).toEqual(['1', '2', '3']);
    expect(wrapper.edges).toHaveLength(2);

    delete wrapper.nodesById[2];
    wrapper.edges = [];
    const { dag } = save(wrapper);
    expect(Object.keys(dag!.nodes!).sort()).toEqual([
      '1',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
    expect(dag!.arcs).toEqual([
      {
        source: { nodeId: 6, slotKey: '' },
        target: { nodeId: 4, slotKey: 'modal' },
      },
    ]);
  });
});

describe("widgets the app doesn't have", () => {
  const pb = unknownWidgets as unknown as DagboardJson;
  const names = (variables: NamedVariable[]) => variables.map((v) => v.name);

  test('load as nodes marked unknown, with their saved slots and values', () => {
    const wrapper = load(pb);

    const colour = wrapper.nodesById[1] as InputWidgetNode;
    expect(colour).toMatchObject({
      type: 'inpWidget',
      subType: 'Color Picker',
      label: 'Colour',
      unknown: true,
      settings: [],
      location: { level: 'dashboard' },
    });
    expect(names(colour.inputs)).toEqual([]);
    expect(names(colour.outputs)).toEqual(['color']);
    const suffix = wrapper.nodesById[4] as InputWidgetNode;
    expect(suffix).toMatchObject({ unknown: true, settings: [] });
    expect(suffix.location.level).toBe('output-panel');
    const sankey = wrapper.nodesById[3] as VizWidgetNode;
    expect(sankey).toMatchObject({
      type: 'vizWidget',
      subType: 'Sankey Chart',
      unknown: true,
      settings: [],
    });
    expect(names(sankey.inputs)).toEqual(['flows']);
    expect(names(sankey.outputs)).toEqual(['selected']);
    expect(sankey.layouts.lg).toMatchObject({ w: 8, h: 3 });
    expect(wrapper.nodesById[5]).not.toHaveProperty('unknown');

    expect(wrapper.edges).toHaveLength(4);
    expect(wrapper.kept!.nodes).toEqual({});
    const value = (id: number) =>
      wrapper.widgetValuesById[id]!.map(({ name, value }) => ({ name, value }));
    expect(value(1)).toEqual([{ name: 'color', value: 'red' }]);
    expect(value(3)).toEqual([{ name: 'selected', value: 'north' }]);
    expect(value(4)).toEqual([{ name: '', value: '!' }]);
  });

  test('are in the DAG with their saved slots', () => {
    const wrapper = load(pb);
    const dag = toDag(wrapper.nodesById, wrapper.edges);
    expect(normalise(dag.nodes)).toEqual(normalise(pb.dag!.nodes));
    expect(normalise(dag.arcs, 'arcs')).toEqual(
      normalise(pb.dag!.arcs, 'arcs')
    );
  });

  test('save unchanged when the dagboard around them changes', () => {
    const wrapper = load(pb);
    const sankey = wrapper.nodesById[3] as VizWidgetNode;
    wrapper.nodesById[3] = {
      ...sankey,
      layouts: { ...sankey.layouts, lg: { ...sankey.layouts.lg, w: 12 } },
    };
    wrapper.nodesById[5] = {
      ...(wrapper.nodesById[5] as VizWidgetNode),
      label: 'Chosen',
    };
    const saved = save(wrapper);

    const [savedSankey, savedText] =
      saved.tabs![0]!.outputPanels![0]!.visualizationWidgets!;
    const [loadedSankey] = pb.tabs![0]!.outputPanels![0]!.visualizationWidgets!;
    expect(savedSankey!.widget).toEqual(loadedSankey!.widget);
    expect(savedSankey!.layoutByLayoutmode).toEqual({
      ...loadedSankey!.layoutByLayoutmode,
      4: { ...loadedSankey!.layoutByLayoutmode!['4'], width: 12 },
    });
    expect(savedText!.widget!.label).toBe('Chosen');
    expect(normalise(saved.inputPanel)).toEqual(normalise(pb.inputPanel));
    expect(normalise(saved.tabs![0]!.outputPanels![0]!.inputPanel)).toEqual(
      normalise(pb.tabs![0]!.outputPanels![0]!.inputPanel)
    );
    expect(normalise(saved.dag)).toEqual(normalise(pb.dag));
    expect(normalise(saved.defaultValues, 'defaultValues')).toEqual(
      normalise(pb.defaultValues, 'defaultValues')
    );
  });
});

// Entries with no widget, as a model's save_dagboard once wrote for a notebook's inputs
describe('widget entries with no widget', () => {
  const pb = {
    dag: {
      nodes: {
        '10': { widget: { outputs: [{ spec: { dataType: { scalar: 'STRING' } } }] } },
        '21': { widget: { inputs: [{ spec: { dataType: { scalar: 'STRING' } } }] } },
      },
      arcs: [{ source: { nodeId: 10 }, target: { nodeId: 21 } }],
    },
    inputPanel: { inputWidgets: [{}, { widget: null }] },
    tabs: [
      {
        name: 'Report',
        inputPanel: { inputWidgets: [{}] },
        outputPanels: [
          {
            title: 'Summary',
            inputPanel: { inputWidgets: [{ widget: null }] },
            visualizationWidgets: [
              {},
              { widget: { id: 21, widgetSubtype: 'Text Output', label: 'Summary' } },
            ],
          },
        ],
      },
    ],
    defaultValues: { '10': { items: [{ value: { scalar: { string: 'north' } } }] } },
  } as unknown as DagboardJson;

  test('load, leaving the entries out and keeping the widget no entry shows', () => {
    const wrapper = load(pb);
    expect(wrapper.dashboard.inputWidgetIds).toEqual([]);
    const tab = wrapper.tabsById[wrapper.dashboard.tabIds[0]!]!;
    expect(tab.inputWidgetIds).toEqual([]);
    const panel = wrapper.outputPanelsById[tab.outputPanelIds[0]!]!;
    expect(panel).toMatchObject({ vizWidgetIds: [21], inputWidgetIds: [] });
    expect(wrapper.nodesById[21]).toMatchObject({ type: 'vizWidget', subType: 'Text Output' });
    expect(wrapper.kept!.nodes['10']).toEqual(pb.dag!.nodes!['10']);
  });

  test('save without them', () => {
    const saved = save(load(pb));
    expect(saved.inputPanel?.inputWidgets ?? []).toEqual([]);
    expect(saved.tabs![0]!.outputPanels![0]!.visualizationWidgets!.map((w) => w.widget?.id)).toEqual([21]);
  });
});

describe('a widget node listed in two entries', () => {
  const FLOAT = { scalar: 'FLOAT' };
  const SERIES = { series: { values: 'FLOAT', container: 'SERIES', index: [] } };
  const entry = (id: number, widgetSubtype: string, label: string) => ({
    widget: { id, widgetSubtype, label },
  });
  const pb = {
    dag: {
      nodes: {
        '3': { widget: { inputs: [{ name: '', spec: { dataType: SERIES } }] } },
        '4': { widget: { outputs: [{ name: '', spec: { dataType: FLOAT } }] } },
        '5': { widget: { outputs: [{ name: '', spec: { dataType: FLOAT } }] } },
        '6': { function: { functionId: '_private/double' } },
      },
    },
    inputPanel: {
      inputWidgets: [entry(4, 'Number', 'Count'), entry(4, 'Number', 'Again')],
    },
    tabs: [
      {
        name: 'Main',
        inputPanel: { inputWidgets: [entry(5, 'Number', 'Size'), entry(4, 'Number', 'Count too')] },
        outputPanels: [
          {
            title: 'Charts',
            inputPanel: { inputWidgets: [entry(5, 'Number', 'Size too')] },
            visualizationWidgets: [
              entry(3, 'Line Chart', 'Prices'),
              // an input widget, and a function node, listed as charts
              entry(4, 'Line Chart', 'Count as a chart'),
              entry(6, 'Line Chart', 'A brick'),
            ],
          },
          { title: 'More', visualizationWidgets: [entry(3, 'Line Chart', 'Prices again')] },
        ],
      },
    ],
  } as unknown as DagboardJson;

  test('loads, showing each in one place: the dagboard\'s input panel, an output panel\'s, a tab\'s, then a chart\'s', () => {
    const wrapper = load(pb);
    expect(wrapper.dashboard.inputWidgetIds).toEqual([4]);
    const tab = wrapper.tabsById[wrapper.dashboard.tabIds[0]!]!;
    // an output panel's input panel before its tab's, as before
    expect(tab.inputWidgetIds).toEqual([]);
    const [charts, more] = tab.outputPanelIds.map((id) => wrapper.outputPanelsById[id]!);
    expect(charts).toMatchObject({ vizWidgetIds: [3], inputWidgetIds: [5] });
    expect(more).toMatchObject({ vizWidgetIds: [] });
    expect(wrapper.nodesById[4]).toMatchObject({ type: 'inpWidget', label: 'Count' });
    expect(wrapper.nodesById[3]).toMatchObject({ type: 'vizWidget', label: 'Prices' });
  });

  test('saves each once', () => {
    const saved = save(load(pb));
    expect(saved.inputPanel?.inputWidgets?.map((w) => w.widget?.id)).toEqual([4]);
    const [tab] = saved.tabs!;
    expect(tab!.inputPanel?.inputWidgets ?? []).toEqual([]);
    expect(tab!.outputPanels!.map((panel) => panel.visualizationWidgets!.map((w) => w.widget?.id))).toEqual([[3], []]);
    expect(tab!.outputPanels![0]!.inputPanel?.inputWidgets?.map((w) => w.widget?.id)).toEqual([5]);
  });
});

/**
 * Fields in the mq-init fixtures that the protobuf messages don't have.  The gateway discards them when mq-init sends
 * the fixtures, so the dagboards studio loads never have them.
 */
function withoutUnknownFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(withoutUnknownFields);
  }
  if (value != null && typeof value == 'object') {
    return Object.fromEntries(
      Object.entries(value)
        // an OutputSpec has only a dataType
        .filter(([k]) => k != 'alias')
        .map(([k, v]) => [k, withoutUnknownFields(v)])
    );
  }
  return value;
}

/**
 * The outputs widgets gained after mq-init recorded its fixtures, by widget subtype, which studio
 * writes from the widget's config when it saves a dagboard: the Network Graph's clicked node
 */
const ADDED_OUTPUTS: Record<string, { name: string; spec: object }[]> = {
  'Network Graph': [
    { name: 'Selected Node', spec: { dataType: { scalar: 'STRING' } } },
  ],
};

/** A fixture's dagboard with the outputs its widgets gained since it was recorded */
function withAddedOutputs(dagboard: DagboardJson): DagboardJson {
  const added = new Map(
    (dagboard.tabs ?? []).flatMap((tab) =>
      (tab.outputPanels ?? []).flatMap((panel) =>
        (panel.visualizationWidgets ?? []).flatMap(({ widget }) =>
          widget?.id != undefined && ADDED_OUTPUTS[widget.widgetSubtype ?? '']
            ? [[String(widget.id), ADDED_OUTPUTS[widget.widgetSubtype!]!]]
            : []
        )
      )
    )
  );
  const nodes = Object.fromEntries(
    Object.entries(dagboard.dag?.nodes ?? {}).map(([id, node]) => {
      const outputs = added.get(id);
      if (!outputs || !node.widget) return [id, node];
      const names = new Set((node.widget.outputs ?? []).map((o) => o.name));
      return [
        id,
        {
          ...node,
          widget: {
            ...node.widget,
            outputs: [
              ...(node.widget.outputs ?? []),
              ...outputs.filter(({ name }) => !names.has(name)),
            ],
          },
        },
      ];
    })
  );
  return { ...dagboard, dag: { ...dagboard.dag, nodes } } as DagboardJson;
}

const MAP_FIELDS = [
  'nodes',
  'outputSlotAliases',
  'defaultValues',
  'layoutByLayoutmode',
  'masked',
];
const ONEOF_FIELDS = [
  'function',
  'widget',
  'passthrough',
  'scalar',
  'series',
  'multimap',
  'dataframe',
  'error',
  'none',
  'float',
  'string',
  'int',
  'bool',
  'timestamp',
  'bytes',
  'floats',
  'strings',
  'ints',
  'bools',
  'timestamps',
];
const ENUM_DEFAULTS: Record<string, string[]> = {
  orientation: ['PORTRAIT'],
  size: ['A0'],
  subdagboardPosition: ['SUBDAGBOARD_NONE'],
  collapsibleOutputPanels: ['COLLAPSIBLE_FLAG'],
  inputsMerging: ['MERGEABLE_FLAG'],
  values: ['UNKNOWN'],
  container: ['SERIES', 'MAP'],
};

/**
 * Returns a dagboard's JSON in one form, so that two dagboards are equal when protobuf reads them as the same message.
 * Field names are in lowerCamelCase, fields with default values and empty messages are left out, timestamps are in one
 * format and arcs are sorted, since their order has no meaning.  Map entries, oneof members and jsonSettings, a
 * google.protobuf.Struct, are kept even when they hold default values.
 */
function normalise(value: unknown, field?: string): unknown {
  if (field == 'jsonSettings') {
    return value == null || Object.keys(value).length == 0 ? undefined : value;
  }
  if (field == 'timestamp' && typeof value == 'string') {
    return new Date(value).toISOString();
  }
  if (Array.isArray(value)) {
    const items = value.map((item) =>
      field == 'items' && typeof item == 'string' && !isNaN(Date.parse(item))
        ? new Date(item).toISOString()
        : normalise(item)
    );
    if (field == 'arcs') {
      items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    }
    return items.length == 0 ? undefined : items;
  }
  if (value != null && typeof value == 'object') {
    const isMap = field != undefined && MAP_FIELDS.includes(field);
    const entries = Object.entries(value).flatMap(([key, v]) => {
      const name = isMap
        ? key
        : key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      const normalised = normalise(v, isMap ? undefined : name);
      if (normalised !== undefined) {
        return [[name, normalised]];
      }
      if (isMap || (ONEOF_FIELDS.includes(name) && v != null)) {
        return [[name, typeof v == 'object' ? {} : v]];
      }
      return [];
    });
    return entries.length == 0 ? undefined : Object.fromEntries(entries);
  }
  if (value == null || value === '' || value === 0 || value === false) {
    return undefined;
  }
  if (field != undefined && ENUM_DEFAULTS[field]?.includes(value as string)) {
    return undefined;
  }
  return value;
}

// Values saved by hand or by a model, which needn't follow the order of the widget's outputs
describe('saved input values', () => {
  const dagboard = (defaultValues: DagboardJson['defaultValues']) =>
    ({
      dag: {
        nodes: {
          '1': { widget: { outputs: [{ name: '', spec: { dataType: { scalar: 'INT' } } }] } },
          '2': {
            widget: {
              outputs: [
                { name: 'from_date', spec: { dataType: { scalar: 'DATE' } } },
                { name: 'to_date', spec: { dataType: { scalar: 'DATE' } } },
              ],
            },
          },
          '3': { widget: { outputs: [{ name: '', spec: { dataType: { scalar: 'FLOAT' } } }] } },
        },
        arcs: [],
      },
      inputPanel: {
        inputWidgets: [
          { widget: { id: 1, widgetSubtype: 'Int Input', label: 'N' } },
          { widget: { id: 2, widgetSubtype: 'Date Range', label: 'Dates' } },
          { widget: { id: 3, widgetSubtype: 'Float Input', label: 'X' } },
        ],
      },
      defaultValues,
    }) as DagboardJson;
  const values = (wrapper: DashboardWrapper, id: number) =>
    wrapper.widgetValuesById[id]!.map(({ name, value }) => ({ name, value }));

  test('are read by name, with the type of their own output', () => {
    const wrapper = load(
      dagboard({
        '1': {
          items: [
            { name: 'other', value: { scalar: { string: 'a' } } },
            { name: '', value: { scalar: { int: '5' } } },
          ],
        },
        '2': {
          items: [
            { name: 'to_date', value: { scalar: { timestamp: '2024-02-01T00:00:00Z' } } },
            { name: 'from_date', value: { scalar: { timestamp: '2024-01-01T00:00:00Z' } } },
          ],
        },
        '3': { items: [{ value: { scalar: { float: 1.5 } } }] },
      })
    );
    expect(values(wrapper, 1)).toEqual([{ name: '', value: 5 }]);
    expect(values(wrapper, 2)).toEqual([
      { name: 'to_date', value: new Date('2024-02-01T00:00:00Z') },
      { name: 'from_date', value: new Date('2024-01-01T00:00:00Z') },
    ]);
    expect(values(wrapper, 3)).toEqual([{ name: '', value: 1.5 }]);
  });

  test("start at their outputs' defaults where none is saved", () => {
    const wrapper = load(
      dagboard({
        '1': { items: [{ name: 'other', value: { scalar: { int: '5' } } }] },
        '2': { items: [{ name: 'to_date', value: { scalar: { timestamp: '2024-02-01T00:00:00Z' } } }] },
      })
    );
    expect(values(wrapper, 1)).toEqual([{ name: '', value: 0 }]);
    expect(values(wrapper, 2)).toEqual([
      { name: 'from_date', value: null },
      { name: 'to_date', value: new Date('2024-02-01T00:00:00Z') },
    ]);
    expect(values(wrapper, 3)).toEqual([{ name: '', value: Number.NaN }]);
    expect(save(wrapper).defaultValues!['1']).toEqual({
      items: [{ name: '', value: { scalar: { int: '0' } } }],
    });
  });
});
