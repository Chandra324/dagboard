// The first-app tutorial's content: seven steps that build a small app, a made-up price
// series, its moving average and a chart of both, whose texts say the prices are made up, from library bricks that both editions carry.
// Each step says from the dagboard as it is whether it's done, so a step done before it's asked
// counts, and undoing one, such as deleting its brick, goes back to it. A step's hints are its
// parts, the furthest on first: it points at the first that applies whose anchor is on screen, the
// `data-tour` of the control to use, and waits while there's none, as the first-use tips skip.
// The tooltip counts the part it shows among them, besides the step. An edition puts its own hints before a step's through its shell slots (`EditionTips`).
import { t } from '@microquant/model/core/i18n/locale';
import type {
  Edge,
  ErrorOrNamedVariableWithValues,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';

/** Its id in the user settings' `seenTips`, beside the first-use tips' sets */
export const FIRST_APP = 'first-app';

/** The library bricks it builds with, as the brick picker names them */
export const PRICES_BRICK = 'feeds.mock.pseudorandom_hloc';
export const AVERAGE_BRICK = 'ta.simple_moving_avg';
/**
 * A feed of real prices, with the same inputs, that the end names to swap in for the made-up ones:
 * keyless, and one the single-user app runs in the browser
 */
export const REAL_PRICES_BRICK = 'feeds.coinbase.hloc_ts';

/** The name it gives the input */
export const INPUT_LABEL = 'Ticker';

/** What to type in the brick picker for the brick: its name, without its folders */
const searchFor = (brick: string) =>
  brick.slice(brick.lastIndexOf('.') + 1);

/** What the steps read: the dagboard, and what the page and the tutorial know around it. */
export interface FirstAppState {
  nodesById: Record<number, NodeType>;
  edges: Edge[];
  valuesByNodeId: Record<number, ErrorOrNamedVariableWithValues>;
  /** The type of the new node whose editor is open, such as a brick picked but not saved yet */
  editing?: NodeType['type'];
  /** Whether Edit is on, while the dagboard computes nothing */
  editMode: boolean;
  /** Whether the dagboard computed again for other inputs since the try step showed */
  tried: boolean;
  /** Whether the dagboard is saved, with no change since */
  saved: boolean;
}

export type FirstAppStepId =
  | 'input'
  | 'brick'
  | 'wire'
  | 'compute'
  | 'chart'
  | 'try'
  | 'save';

export interface FirstAppHint {
  /** The `data-tour` of the control it points at */
  anchor: string;
  /** At most two sentences */
  text: string;
  /** Whether it applies now: without it, whenever its anchor is on screen */
  when?: (state: FirstAppState) => boolean;
  /**
   * What the option to pick in the list that its control opens has in its name, such as a brick's
   * path, which the list's options carry with their node's number
   */
  option?: string;
  /**
   * The exact value it asks for, which the tooltip shows with Fill in, to put it in its control's
   * field without typing it
   */
  fill?: string;
}

interface FirstAppStep {
  id: FirstAppStepId;
  title: string;
  hints: FirstAppHint[];
  done: (state: FirstAppState) => boolean;
}

const idsOf = (state: FirstAppState, type: NodeType['type']): number[] =>
  Object.entries(state.nodesById)
    .filter(([, node]) => node.type === type)
    .map(([id]) => Number(id));

const hasValue = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0);

/**
 * Whether each of the node's inputs without a default has a value: a wire into it, or one typed,
 * so that it can compute.
 */
function inputsSet(
  nodeId: number,
  node: NodeType,
  edges: Edge[]
): boolean {
  return node.inputs.every(
    ({ name, defaultValue, fixtureValue }) =>
      defaultValue !== undefined ||
      hasValue(fixtureValue) ||
      edges.some(
        (edge) =>
          edge.targetNodeId === nodeId && edge.targetVariableName === name
      )
  );
}

/** The nodes of type `to` that a node of type `from` feeds, and whose inputs are all set */
function fed(
  state: FirstAppState,
  from: NodeType['type'],
  to: NodeType['type']
): number[] {
  return idsOf(state, to).filter(
    (id) =>
      inputsSet(id, state.nodesById[id]!, state.edges) &&
      state.edges.some(
        (edge) =>
          edge.targetNodeId === id &&
          state.nodesById[edge.sourceNodeId]?.type === from
      )
  );
}

/** A chart that a brick feeds, whatever it shows yet */
const hasChart = (state: FirstAppState) =>
  fed(state, 'function', 'vizWidget').length > 0;

/** A chart that a brick feeds, which shows what the bricks computed */
const chartShows = (state: FirstAppState) =>
  fed(state, 'function', 'vizWidget').some((id) => {
    const shown = state.valuesByNodeId[id];
    return (
      shown !== undefined &&
      shown.error === undefined &&
      shown.values.some(({ value }) => hasValue(value))
    );
  });

const TURN_EDIT_OFF: FirstAppHint = {
  anchor: 'dagboard-toolbar-edit',
  get text() {
    return t('Turn Edit off to use your app: its bricks compute then. While Edit is on, the inputs wait and nothing computes.');
  },
  when: ({ editMode }) => editMode,
};

// While Edit is off, a step that adds to the dagboard waits for it
const TURN_EDIT_ON: FirstAppHint = {
  anchor: 'dagboard-toolbar-edit',
  get text() {
    return t('Turn Edit on to add to your app.');
  },
  when: ({ editMode }) => !editMode,
};

export const FIRST_APP_STEPS: FirstAppStep[] = [
  {
    id: 'input',
    get title() {
      return t('Add an input');
    },
    hints: [
      {
        anchor: 'node-editor-label',
        get text() {
          return t('Name it Ticker, then Save.');
        },
        fill: INPUT_LABEL,
        when: ({ editing }) => editing === 'inpWidget',
      },
      {
        anchor: 'input-widget-card-text-input',
        get text() {
          return t('Pick Text Input, since a ticker is a word, such as AAPL.');
        },
      },
      {
        anchor: 'dagboard-add-input',
        get text() {
          return t('Pick Input Brick: a value that the people using your app set.');
        },
      },
      {
        anchor: 'dagboard-add-floating',
        get text() {
          return t('Your app will chart made-up prices for a ticker. Click the + to add an input for the ticker.');
        },
      },
      TURN_EDIT_ON,
    ],
    done: (state) => idsOf(state, 'inpWidget').length > 0,
  },
  {
    id: 'brick',
    get title() {
      return t('Add a Logic Brick');
    },
    hints: [
      {
        anchor: 'function-widget-form',
        fill: searchFor(PRICES_BRICK),
        get text() {
          return t('Type pseudorandom_hloc, and pick {brick}. It makes up random daily prices for any ticker, not real ones.', { brick: PRICES_BRICK });
        },
      },
      {
        anchor: 'dagboard-add-logic',
        get text() {
          return t('Pick Logic Brick: Python that computes, yours or a library’s.');
        },
      },
      {
        anchor: 'dagboard-add-floating',
        get text() {
          return t('Click the + again, for a brick that makes the prices.');
        },
      },
      TURN_EDIT_ON,
    ],
    // Picked counts: its editor, open on it, is where the next step wires it
    done: (state) =>
      state.editing === 'function' || idsOf(state, 'function').length > 0,
  },
  {
    id: 'wire',
    get title() {
      return t('Wire the input to the brick');
    },
    hints: [
      {
        anchor: 'input-slot-connector-id',
        get text() {
          return t('Pick Ticker for id, so the brick reads your input. Set start_date to T-1Y and end_date to Today, then Save.');
        },
      },
      // The first input's link, which is id's
      {
        anchor: 'reference-toggle',
        get text() {
          return t('Turn on the link beside id, and pick Ticker. Set start_date to T-1Y and end_date to Today, then Save.');
        },
        when: ({ editing }) => editing !== 'vizWidget',
      },
      {
        anchor: 'dagboard-brick',
        get text() {
          return t('Click the brick to open it. It needs the ticker and its dates.');
        },
      },
      {
        anchor: 'dagboard-bricks-tab',
        get text() {
          return t('Your Logic Bricks are in the ƒx tab. Open it, then the brick.');
        },
      },
      TURN_EDIT_ON,
    ],
    done: (state) => fed(state, 'inpWidget', 'function').length > 0,
  },
  {
    id: 'compute',
    get title() {
      return t('Compute something from it');
    },
    hints: [
      {
        anchor: 'input-slot-connector-ts',
        get text() {
          return t('Pick {brick} for ts, the prices brick’s output, so the average reads its prices. Then Save.', { brick: PRICES_BRICK });
        },
        option: PRICES_BRICK,
      },
      {
        anchor: 'function-widget-form',
        fill: searchFor(AVERAGE_BRICK),
        get text() {
          return t('Type simple_moving_avg, and pick {brick}: the average of the last 12 closes.', { brick: AVERAGE_BRICK });
        },
      },
      {
        anchor: 'dagboard-add-logic',
        get text() {
          return t('Pick Logic Brick again.');
        },
      },
      {
        anchor: 'dagboard-add-floating',
        get text() {
          return t('Click the + for a second brick, which averages the prices. Graph shows the wire you just made.');
        },
      },
      TURN_EDIT_ON,
    ],
    done: (state) => fed(state, 'function', 'function').length > 0,
  },
  {
    id: 'chart',
    get title() {
      return t('Show it on a chart');
    },
    hints: [
      // Its last part first, once Edit is off, as the hints go furthest first
      {
        anchor: 'dagboard-inputs',
        get text() {
          return t('The bricks compute now: the chart shows made-up prices and their average, for the ticker in Ticker, or for none yet. Type one there, such as AAPL.');
        },
        when: (state) => hasChart(state) && !state.editMode,
      },
      { ...TURN_EDIT_OFF, when: (state) => hasChart(state) && state.editMode },
      {
        anchor: 'input-slot-connector-',
        get text() {
          return t('Pick {brick}, the average brick’s output, then Save.', { brick: AVERAGE_BRICK });
        },
        option: AVERAGE_BRICK,
        when: ({ editing }) => editing === 'vizWidget',
      },
      {
        anchor: 'input-widget-card-line-chart',
        get text() {
          return t('Pick Line Chart.');
        },
      },
      {
        anchor: 'dagboard-add-viz',
        get text() {
          return t('Pick Viz Brick: a chart, a table or a text that shows results.');
        },
      },
      {
        anchor: 'dagboard-add-floating',
        get text() {
          return t('Click the + to show the prices and their average on a chart.');
        },
        when: (state) => !hasChart(state),
      },
      TURN_EDIT_ON,
    ],
    done: chartShows,
  },
  {
    id: 'try',
    get title() {
      return t('Try it');
    },
    hints: [
      TURN_EDIT_OFF,
      {
        anchor: 'dagboard-inputs',
        get text() {
          return t('The chart shows made-up prices and their average, for no ticker until you type one. Type a ticker in Ticker, such as AAPL, and it computes again, as Refresh beside the inputs does.');
        },
      },
    ],
    done: ({ tried }) => tried,
  },
  {
    id: 'save',
    get title() {
      return t('Save and name it');
    },
    hints: [
      {
        anchor: 'save-dashboard-name-input',
        get text() {
          return t('Name your app, such as Prices, then Save.');
        },
      },
      {
        anchor: 'save-dashboard-button',
        get text() {
          return t('Save keeps your app, with a name of its own.');
        },
      },
    ],
    done: ({ saved }) => saved,
  },
];

/**
 * The step to show: the first not done and not skipped, or -1 once there's none, or `back`, the
 * step the user went back to, while it's before that one.
 */
export function stepToShow(
  state: FirstAppState,
  skipped: readonly FirstAppStepId[] = [],
  back?: number
): number {
  const next = FIRST_APP_STEPS.findIndex(
    (step) => !skipped.includes(step.id) && !step.done(state)
  );
  return back !== undefined && next !== -1 && back < next ? back : next;
}

/**
 * The hint to show for the step: of the edition's, then its own, the first that applies whose
 * anchor `shows`, or undefined while none does.
 */
export function hintToShow(
  step: FirstAppStep,
  state: FirstAppState,
  shows: (anchor: string) => boolean,
  editionHints: Partial<Record<FirstAppStepId, FirstAppHint[]>> = {}
): FirstAppHint | undefined {
  return [...(editionHints[step.id] ?? []), ...step.hints].find(
    (hint) => (hint.when?.(state) ?? true) && shows(hint.anchor)
  );
}

/** Whether the hint is a part of its step, rather than one that only says to turn Edit on or off */
const isPart = (hint: FirstAppHint) => hint.anchor !== TURN_EDIT_ON.anchor;

/**
 * Which of its step's parts the hint shown is, from the first to do, of how many: a hint that only
 * says to turn Edit on or off counts as the part after it, and an edition's as the part it stands
 * for, by its anchor. Undefined for a step of one part, or a hint that stands for none.
 */
export function partOf(
  step: FirstAppStep,
  hint: FirstAppHint
): { part: number; parts: number } | undefined {
  const parts = step.hints.filter(isPart).length;
  const own = step.hints.indexOf(hint);
  const at =
    own !== -1
      ? own
      : step.hints.findIndex((each) => isPart(each) && each.anchor === hint.anchor);
  if (parts < 2 || at === -1) return undefined;
  const after = step.hints.slice(at + 1).filter(isPart).length;
  return { part: Math.min(parts, after + 1), parts };
}
