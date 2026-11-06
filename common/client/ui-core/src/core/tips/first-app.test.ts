// The first-app tutorial's steps, against a new dagboard's store as the editors change it:
// each step is done once the dagboard says so, whenever it was done, undoing one goes back to it,
// and its hints point at the first control that applies and is on screen.
import type {
  FunctionNode,
  InputWidgetNode,
  NodeType,
  VizWidgetNode,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import fromDashboard from '@microquant/model/dashboards/utils/converters/dashboard-converter/dashboard-converter';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  defaultDashboard,
  defaultSearchMetadata,
} from '../../dashboards/hooks/useDashboard.ts';
import { createDagboardStore } from '../../dashboards/providers/DagboardProvider/DagboardProvider.tsx';
import { defaultWidgetRegistry } from '../../dashboards/widgets/widgetRegistry.ts';
import { fakeBackend } from '../backend/fake-backend.ts';
import {
  AVERAGE_BRICK,
  FIRST_APP_STEPS,
  hintToShow,
  INPUT_LABEL,
  partOf,
  PRICES_BRICK,
  REAL_PRICES_BRICK,
  stepToShow,
  type FirstAppState,
  type FirstAppStepId,
} from './first-app.ts';
import { dagboardKey, useFirstAppStore } from './useFirstAppStore.ts';

afterEach(() => {
  useFirstAppStore.setState(useFirstAppStore.getInitialState());
});

/** A new dagboard's store, empty, as the dagboard's page opens it */
const newDagboard = () =>
  createDagboardStore(
    fromDashboard(
      'local',
      'mine',
      NEW_PAGE_ID,
      defaultDashboard(),
      defaultSearchMetadata,
      defaultWidgetRegistry
    ),
    defaultWidgetRegistry,
    vi.fn(),
    true,
    false,
    [],
    vi.fn() as unknown as Parameters<typeof createDagboardStore>[6],
    fakeBackend().dagCompute
  );

type Dagboard = ReturnType<typeof newDagboard>;

const configOf = (kind: 'input' | 'visualization', subType: string) =>
  defaultWidgetRegistry.get(kind, subType)!.config;

// The nodes as the editors make them: the input and chart from their widgets, the bricks with the
// library's inputs
const ticker = (): InputWidgetNode => {
  const { inputs, outputs, settings } = configOf('input', 'Text Input');
  return {
    type: 'inpWidget',
    label: 'Ticker',
    location: { level: 'dashboard' },
    subType: 'Text Input',
    inputs: [...inputs],
    outputs: [...outputs],
    settings: [...settings],
  } as InputWidgetNode;
};

const brick = (path: string, inputs: NamedVariable[]): FunctionNode =>
  ({
    type: 'function',
    functionId: `_root.lib/examples/${path}`,
    inputs,
    outputs: [{ name: '', type: 'unknown', container: 'dataframe' }],
    settings: [],
  }) as unknown as FunctionNode;

const date = (name: string): NamedVariable =>
  ({ name, type: 'date', container: 'scalar' }) as NamedVariable;

const prices = () =>
  brick(PRICES_BRICK, [
    { name: 'id', type: 'str', container: 'scalar' },
    date('start_date'),
    date('end_date'),
  ]);

const average = () =>
  brick(AVERAGE_BRICK, [
    { name: 'ts', type: 'unknown', container: 'dataframe' },
    { name: 'window', type: 'int', container: 'scalar', defaultValue: 12 },
  ] as NamedVariable[]);

const chart = (): VizWidgetNode => {
  const { inputs, outputs, settings } = configOf('visualization', 'Line Chart');
  return {
    type: 'vizWidget',
    label: '',
    subType: 'Line Chart',
    inputs: [...inputs],
    outputs: [...outputs],
    settings: [...settings],
    layouts: {},
  } as unknown as VizWidgetNode;
};

const wire = (
  dagboard: Dagboard,
  sourceNodeId: number,
  targetNodeId: number,
  targetVariableName: string
) =>
  dagboard.getState().addEdge({
    sourceNodeId,
    sourceVariableName: '',
    targetNodeId,
    targetVariableName,
  });

// The dates the wire step sets in the prices brick's editor
const withDates = (dagboard: Dagboard, nodeId: number) =>
  dagboard.getState().updateNode(nodeId, {
    inputs: (dagboard.getState().nodesById[nodeId] as NodeType).inputs.map(
      (input) =>
        input.name === 'id'
          ? input
          : { ...input, fixtureValue: input.name === 'end_date' ? 'T' : 'T-1Y' }
    ) as NamedVariable[],
  });

// What the chart shows once the bricks have computed
const shows = (dagboard: Dagboard, nodeId: number, value: unknown) =>
  dagboard.setState((state) => {
    state.valuesByNodeId[nodeId] = {
      values: [{ name: '', type: 'float', container: 'series', value }],
    } as never;
  });

/** What the steps read, the dagboard's with the page's, Edit on and nothing tried or saved yet */
const stateOf = (
  dagboard: Dagboard,
  page: Partial<FirstAppState> = {}
): FirstAppState => {
  const { nodesById, edges, valuesByNodeId } = dagboard.getState();
  return {
    nodesById,
    edges,
    valuesByNodeId,
    editMode: true,
    tried: false,
    saved: false,
    ...page,
  };
};

/** The step it shows, by its id, or none */
const stepOf = (
  state: FirstAppState,
  skipped: FirstAppStepId[] = [],
  back?: number
): FirstAppStepId | 'none' =>
  FIRST_APP_STEPS[stepToShow(state, skipped, back)]?.id ?? 'none';

const ALL = FIRST_APP_STEPS.map(({ id }) => id);

const step = (id: FirstAppStepId) =>
  FIRST_APP_STEPS.find((each) => each.id === id)!;

/** The anchor of the hint it shows for the step, with these anchors on screen */
const pointsAt = (
  id: FirstAppStepId,
  state: FirstAppState,
  onScreen: string[]
) => hintToShow(step(id), state, (anchor) => onScreen.includes(anchor))?.anchor;

describe("the first-app tutorial's steps", () => {
  test('are the seven, in order', () => {
    expect(FIRST_APP_STEPS.map(({ id }) => id)).toEqual([
      'input',
      'brick',
      'wire',
      'compute',
      'chart',
      'try',
      'save',
    ]);
  });

  test('each move on once the dagboard has what they ask for, to a chart with data, tried and saved', () => {
    const dagboard = newDagboard();
    expect(stepOf(stateOf(dagboard))).toBe('input');

    const input = dagboard.getState().createNewNode(ticker());
    expect(stepOf(stateOf(dagboard))).toBe('brick');

    // The prices brick, picked in its editor, before it's saved
    expect(stepOf(stateOf(dagboard, { editing: 'function' }))).toBe('wire');
    const hloc = dagboard.getState().createNewNode(prices());
    expect(stepOf(stateOf(dagboard))).toBe('wire');
    // Wired, but without its dates, it can't compute
    wire(dagboard, input, hloc, 'id');
    expect(stepOf(stateOf(dagboard))).toBe('wire');
    withDates(dagboard, hloc);
    expect(stepOf(stateOf(dagboard))).toBe('compute');

    const sma = dagboard.getState().createNewNode(average());
    expect(stepOf(stateOf(dagboard))).toBe('compute');
    wire(dagboard, hloc, sma, 'ts');
    expect(stepOf(stateOf(dagboard))).toBe('chart');

    // The chart, until it shows what the bricks computed
    const line = dagboard.getState().createNewNode(chart());
    wire(dagboard, sma, line, '');
    expect(stepOf(stateOf(dagboard))).toBe('chart');
    dagboard.setState((state) => {
      state.valuesByNodeId[line] = {
        error: { code: 'ERROR', msg: 'no ticker' },
        values: [],
      } as never;
    });
    expect(stepOf(stateOf(dagboard))).toBe('chart');
    // An empty series is no data yet
    shows(dagboard, line, []);
    expect(stepOf(stateOf(dagboard))).toBe('chart');
    shows(dagboard, line, [101.5, 102.25]);
    expect(stepOf(stateOf(dagboard))).toBe('try');

    expect(stepOf(stateOf(dagboard, { tried: true }))).toBe('save');
    expect(stepOf(stateOf(dagboard, { tried: true, saved: true }))).toBe(
      'none'
    );
  });

  test('count what was done before they asked: an input already there, and an average without its input', () => {
    const dagboard = newDagboard();
    const input = dagboard.getState().createNewNode(ticker());
    expect(stepOf(stateOf(dagboard))).toBe('brick');

    // A brick that computes from another, before the input is wired: the first step left is the wire
    const hloc = dagboard.getState().createNewNode(prices());
    withDates(dagboard, hloc);
    const sma = dagboard.getState().createNewNode(average());
    wire(dagboard, hloc, sma, 'ts');
    expect(stepOf(stateOf(dagboard))).toBe('wire');
    wire(dagboard, input, hloc, 'id');
    expect(stepOf(stateOf(dagboard))).toBe('chart');
  });

  test('go back to the brick when it is deleted while the wire step shows', () => {
    const dagboard = newDagboard();
    dagboard.getState().createNewNode(ticker());
    const hloc = dagboard.getState().createNewNode(prices());
    expect(stepOf(stateOf(dagboard))).toBe('wire');
    dagboard.getState().removeNode(hloc);
    expect(stepOf(stateOf(dagboard))).toBe('brick');
  });

  test('skip a skipped step, and show the step gone back to while it is before the first left', () => {
    const state = stateOf(newDagboard());
    expect(stepOf(state, ['input'])).toBe('brick');
    expect(stepOf(state, ['input', 'brick'])).toBe('wire');
    expect(stepOf(state, ['input'], 0)).toBe('input');
    // Back past the first step left shows that one
    expect(stepOf(state, [], 3)).toBe('input');
    expect(stepOf({ ...state, tried: true, saved: true }, [...ALL], 2)).toBe(
      'none'
    );
  });
});

describe("the first-app tutorial's hints", () => {
  test('point at the furthest control on screen, and wait while none is', () => {
    const state = stateOf(newDagboard());
    expect(pointsAt('input', state, ['dagboard-add-floating'])).toBe(
      'dagboard-add-floating'
    );
    // The + menu, open
    expect(
      pointsAt('input', state, ['dagboard-add-floating', 'dagboard-add-input'])
    ).toBe('dagboard-add-input');
    expect(pointsAt('input', state, ['input-widget-card-text-input'])).toBe(
      'input-widget-card-text-input'
    );
    // The input's label, in its editor, only while the editor's on a new input
    expect(pointsAt('input', state, ['node-editor-label'])).toBeUndefined();
    expect(
      pointsAt('input', { ...state, editing: 'inpWidget' }, [
        'node-editor-label',
      ])
    ).toBe('node-editor-label');
    expect(pointsAt('input', state, [])).toBeUndefined();
  });

  test('ask for Edit on while it is off, to add, and off once there is a chart, to compute', () => {
    const dagboard = newDagboard();
    const off = stateOf(dagboard, { editMode: false });
    expect(
      pointsAt('input', off, ['dagboard-toolbar-edit', 'dagboard-inputs'])
    ).toBe('dagboard-toolbar-edit');
    expect(
      hintToShow(step('input'), off, () => true)?.text ?? ''
    ).not.toContain('Turn Edit off');

    const input = dagboard.getState().createNewNode(ticker());
    const hloc = dagboard.getState().createNewNode(prices());
    wire(dagboard, input, hloc, 'id');
    withDates(dagboard, hloc);
    const sma = dagboard.getState().createNewNode(average());
    wire(dagboard, hloc, sma, 'ts');
    const line = dagboard.getState().createNewNode(chart());
    wire(dagboard, sma, line, '');
    const onScreen = ['dagboard-toolbar-edit', 'dagboard-inputs'];
    const edit = hintToShow(step('chart'), stateOf(dagboard), (anchor) =>
      onScreen.includes(anchor)
    );
    expect(edit?.anchor).toBe('dagboard-toolbar-edit');
    expect(edit?.text).toContain('Turn Edit off');
    expect(
      pointsAt('chart', stateOf(dagboard, { editMode: false }), onScreen)
    ).toBe('dagboard-inputs');
  });

  test("put the edition's own before a step's", () => {
    const state = stateOf(newDagboard());
    const own = { anchor: 'save-dashboard-name-input', text: 'Its bucket.' };
    expect(
      hintToShow(step('save'), state, () => true, { save: [own] })
    ).toEqual(own);
    expect(
      hintToShow(step('save'), state, () => true, { input: [own] })?.text
    ).toBe('Name your app, such as Prices, then Save.');
  });

  test("name the library's bricks, as the brick picker and the inputs' lists do, and say each in at most two sentences", () => {
    expect(step('brick').hints[0]!.text).toContain(PRICES_BRICK);
    expect(step('compute').hints[1]!.text).toContain(AVERAGE_BRICK);
    // The output to pick, as the input's list names it, and marked in it
    const pickIn = (id: FirstAppStepId, anchor: string) =>
      step(id).hints.find((hint) => hint.anchor === anchor)!;
    for (const [hint, brick] of [
      [pickIn('compute', 'input-slot-connector-ts'), PRICES_BRICK],
      [pickIn('chart', 'input-slot-connector-'), AVERAGE_BRICK],
    ] as const) {
      expect(hint.text).toContain(`Pick ${brick}`);
      expect(hint.option).toBe(brick);
    }
    for (const { hints } of FIRST_APP_STEPS) {
      for (const { text } of hints) {
        expect(
          text.split(/[.?!](?:\s|$)/).filter(Boolean).length
        ).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe("the first-app tutorial's prices", () => {
  test('are said to be made up where the bricks start to compute, with no ticker yet, and nowhere real', () => {
    const textOf = (id: FirstAppStepId, anchor: string) =>
      step(id).hints.find((hint) => hint.anchor === anchor)!.text;
    expect(textOf('brick', 'function-widget-form')).toContain('not real ones');
    expect(textOf('chart', 'dagboard-inputs')).toContain('made-up prices');
    expect(textOf('chart', 'dagboard-inputs')).toContain('or for none yet');
    expect(textOf('try', 'dagboard-inputs')).toContain('made-up prices');
    expect(textOf('try', 'dagboard-toolbar-edit')).toContain(
      'its bricks compute then'
    );
    for (const { hints } of FIRST_APP_STEPS) {
      for (const { text } of hints) {
        expect(text).not.toMatch(/\b(market|live|real prices)\b/i);
      }
    }
    expect(REAL_PRICES_BRICK).not.toBe(PRICES_BRICK);
  });
});

describe("the first-app tutorial's parts", () => {
  /** The part that the hint shown is, with these anchors on screen, as "part/parts" */
  const partAt = (
    id: FirstAppStepId,
    state: FirstAppState,
    onScreen: string[],
    editionHints?: Parameters<typeof hintToShow>[3]
  ) => {
    const hint = hintToShow(
      step(id),
      state,
      (anchor) => onScreen.includes(anchor),
      editionHints
    );
    const part = hint && partOf(step(id), hint);
    return part && `${part.part}/${part.parts}`;
  };

  test("are each step's hints but Turn Edit on or off, and count none for a step of one", () => {
    const counts = FIRST_APP_STEPS.map(
      (each) => partOf(each, each.hints[0]!)?.parts
    );
    expect(counts).toEqual([4, 3, 4, 4, 5, undefined, 2]);
  });

  test('count up as each is done, and down as one is undone', () => {
    const state = stateOf(newDagboard());
    expect(partAt('input', state, ['dagboard-add-floating'])).toBe('1/4');
    expect(
      partAt('input', state, ['dagboard-add-floating', 'dagboard-add-input'])
    ).toBe('2/4');
    expect(partAt('input', state, ['input-widget-card-text-input'])).toBe(
      '3/4'
    );
    expect(
      partAt('input', { ...state, editing: 'inpWidget' }, [
        'node-editor-label',
      ])
    ).toBe('4/4');
    // The editor closed without a save: back to the +
    expect(partAt('input', state, ['dagboard-add-floating'])).toBe('1/4');
    // Turn Edit on counts as the first part, which it leads to
    expect(
      partAt('input', stateOf(newDagboard(), { editMode: false }), [
        'dagboard-toolbar-edit',
      ])
    ).toBe('1/4');
    expect(partAt('brick', state, ['function-widget-form'])).toBe('3/3');
    expect(partAt('wire', state, ['dagboard-bricks-tab'])).toBe('1/4');
    expect(partAt('wire', state, ['reference-toggle'])).toBe('3/4');
    expect(partAt('compute', state, ['input-slot-connector-ts'])).toBe('4/4');
    expect(partAt('save', state, ['save-dashboard-button'])).toBe('1/2');
    expect(partAt('try', state, ['dagboard-inputs'])).toBeUndefined();
  });

  test("end the chart step with Edit off, after Turn Edit off, and count an edition's hint as the part it stands for", () => {
    const dagboard = newDagboard();
    const input = dagboard.getState().createNewNode(ticker());
    const hloc = dagboard.getState().createNewNode(prices());
    wire(dagboard, input, hloc, 'id');
    withDates(dagboard, hloc);
    const sma = dagboard.getState().createNewNode(average());
    wire(dagboard, hloc, sma, 'ts');
    expect(partAt('chart', stateOf(dagboard), ['dagboard-add-floating'])).toBe(
      '1/5'
    );
    expect(
      partAt('chart', stateOf(dagboard, { editing: 'vizWidget' }), [
        'input-slot-connector-',
      ])
    ).toBe('4/5');
    const line = dagboard.getState().createNewNode(chart());
    wire(dagboard, sma, line, '');
    const onScreen = ['dagboard-toolbar-edit', 'dagboard-inputs'];
    expect(partAt('chart', stateOf(dagboard), onScreen)).toBe('5/5');
    expect(
      partAt('chart', stateOf(dagboard, { editMode: false }), onScreen)
    ).toBe('5/5');

    const state = stateOf(newDagboard());
    const own = { anchor: 'save-dashboard-name-input', text: 'Its bucket.' };
    expect(
      partAt('save', state, ['save-dashboard-name-input'], { save: [own] })
    ).toBe('2/2');
    expect(
      partOf(step('save'), { anchor: 'elsewhere', text: 'Somewhere.' })
    ).toBeUndefined();
  });
});

describe("the first-app tutorial's Fill in", () => {
  test('offers the exact values its hints ask to type, from its data, where they are typed', () => {
    const fills = FIRST_APP_STEPS.flatMap((each) =>
      each.hints
        .filter((hint) => hint.fill !== undefined)
        .map((hint) => [each.id, hint.anchor, hint.fill])
    );
    expect(fills).toEqual([
      ['input', 'node-editor-label', INPUT_LABEL],
      ['brick', 'function-widget-form', 'pseudorandom_hloc'],
      ['compute', 'function-widget-form', 'simple_moving_avg'],
    ]);
    expect(PRICES_BRICK.endsWith('.pseudorandom_hloc')).toBe(true);
    expect(AVERAGE_BRICK.endsWith('.simple_moving_avg')).toBe(true);
    // Each is what its English text asks for
    for (const { hints } of FIRST_APP_STEPS) {
      for (const { text, fill } of hints) {
        if (fill !== undefined) expect(text).toContain(fill);
      }
    }
  });
});

describe("the first-app tutorial's store", () => {
  test('offers it on a dagboard, or starts it there at once when Learn more asked', () => {
    const { offer, ask, start } = useFirstAppStore.getState();
    offer('local/mine/_new');
    expect(useFirstAppStore.getState()).toMatchObject({
      status: 'offered',
      dagboard: 'local/mine/_new',
      offered: true,
    });
    start();
    expect(useFirstAppStore.getState().status).toBe('running');

    ask();
    expect(useFirstAppStore.getState()).toMatchObject({
      status: 'idle',
      asked: true,
    });
    offer('local/mine/_new');
    expect(useFirstAppStore.getState()).toMatchObject({
      status: 'running',
      asked: false,
      skipped: [],
    });
  });

  test('goes back, skips, and goes on from a step gone back to', () => {
    const { skip, goBack, goNext } = useFirstAppStore.getState();
    goBack(1);
    expect(useFirstAppStore.getState().back).toBe(1);
    // Next from step 2 with step 5 left goes to step 3
    goNext(1, 4);
    expect(useFirstAppStore.getState().back).toBe(2);
    goNext(2, 3);
    expect(useFirstAppStore.getState().back).toBeUndefined();
    goBack(0);
    skip('input');
    expect(useFirstAppStore.getState()).toMatchObject({
      skipped: ['input'],
      back: undefined,
    });
  });

  test('follows its dagboard to where it is saved, and no other', () => {
    const { offer, saved } = useFirstAppStore.getState();
    offer(dagboardKey('local', 'mine', NEW_PAGE_ID));
    saved(dagboardKey('local', 'mine', 'other'), 'local/mine/Other');
    expect(useFirstAppStore.getState().dagboard).toBe('local/mine/_new');
    saved(dagboardKey('local', 'mine', NEW_PAGE_ID), 'local/mine/Prices');
    expect(useFirstAppStore.getState().dagboard).toBe('local/mine/Prices');
  });
});
