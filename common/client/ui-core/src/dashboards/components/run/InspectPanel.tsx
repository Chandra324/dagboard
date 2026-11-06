import { dateTimeFormat, numberFormat, t } from '@microquant/model/core/i18n/locale';
import { memo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  Button,
  Drawer,
  Group,
  Pagination,
  Stack,
  Tabs,
  Text,
  Title,
} from '@mantine/core';
import type {
  ErrorOrNamedVariableWithValues,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import { FormField } from '../../../core/common/CommonForm/components/FormField.tsx';
import { brickNameOf } from '../../../functions/utils/fn-utils.ts';
import {
  NodeError,
  NodeLogs,
} from '../../edit-mode/view-node-data/components/NodeDataOutputs.tsx';
import { focusAfterWire } from '../../graph/view/wire-focus.ts';
import { wireId, wireLabel } from '../../graph/view/wires.ts';
import { WIRE_STATE_LABELS, wireStateOf } from '../../graph/wire-state.ts';
import {
  useDagboardContext,
  type Inspected,
} from '../../providers/DagboardProvider/DagboardProvider.tsx';
import type { NodeRunState } from '../../providers/DagboardProvider/utils/runProgress.ts';
import {
  downloadValue,
  isCut,
  isTable,
  PAGE_ROWS,
  rowCount,
  shownValue,
  tablePage,
} from './inspect-values.ts';
import { formatElapsed } from './run-utils.ts';

/** The panel's width, at most the window's, which the graph's Show in graph fits the view beside */
export const INSPECT_PANEL_WIDTH = 620;

/**
 * The run details of the graph's box or wire last clicked, in a drawer at the right until
 * the right sidebar, over neither the graph nor the dagboard, so another click shows
 * another's: a box's state and time, its error and logs, then its outputs and its inputs; a wire's
 * value, its source's output, an edge a tab. Big tables show a page at a time, long text and long
 * lists are cut short, and each value downloads in full. It changes nothing, beside the runtime graph and the
 * editor alike, except that a wire's has a Delete in the graph editor, unlocked, which works by
 * touch too. A line at its top and one under each section's title say what they show, from
 * which run, and a left border sets it apart from the page, in dark mode too.
 */
function InspectPanel() {
  // ** global state ** //
  const inspected = useDagboardContext((s) => s.inspected);
  const inspect = useDagboardContext((s) => s.inspect);

  return (
    <Drawer
      opened={inspected !== null}
      onClose={() => inspect(null)}
      position="right"
      size={INSPECT_PANEL_WIDTH}
      withOverlay={false}
      lockScroll={false}
      trapFocus={false}
      closeButtonProps={{ 'aria-label': t('Close') }}
      styles={{
        content: {
          borderLeft: '1px solid var(--mantine-color-default-border)',
        },
      }}
      title={inspected && <InspectedTitle inspected={inspected} />}
      data-tour="dagboard-inspect-panel"
    >
      {inspected &&
        ('nodeId' in inspected ? (
          // keyed, so that another box's values open at their first page
          <NodeDetails key={inspected.nodeId} nodeId={inspected.nodeId} />
        ) : (
          <WireDetails
            key={`${inspected.sourceNodeId}-${inspected.targetNodeId}`}
            inspected={inspected}
          />
        ))}
    </Drawer>
  );
}

/**
 * A node's name, as its box shows it: its brick's, without the namespace or module its function id
 * has, or its widget's label. It titles the panel and names its downloads.
 */
function nodeName(node: NodeType | undefined, nodeId: number): string {
  if (node === undefined) {
    return `${nodeId}`;
  }
  return node.type === 'function'
    ? brickNameOf(node.functionId).name
    : node.label;
}

const KINDS: Record<NodeType['type'], () => string> = {
  function: () => 'Logic Brick',
  inpWidget: () => t('Input'),
  vizWidget: () => t('Chart'),
};

function InspectedTitle({ inspected }: { inspected: Inspected }) {
  // ** global state ** //
  const nodesById = useDagboardContext((s) => s.nodesById);

  if ('nodeId' in inspected) {
    const node = nodesById[inspected.nodeId];
    return (
      <Stack gap={0}>
        <Title order={4} style={{ wordBreak: 'break-word' }}>
          {nodeName(node, inspected.nodeId)}
        </Title>
        {node && (
          <Text size="xs" c="dimmed">
            {KINDS[node.type]()}
          </Text>
        )}
      </Stack>
    );
  }
  const { sourceNodeId, targetNodeId } = inspected;
  return (
    <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
      <Stack gap={0} miw={0}>
        <Title order={4} style={{ wordBreak: 'break-word' }}>
          {`${nodeName(nodesById[sourceNodeId], sourceNodeId)} → ${nodeName(nodesById[targetNodeId], targetNodeId)}`}
        </Title>
        <Text size="xs" c="dimmed">
          {t('Wire')}
        </Text>
      </Stack>
      <DeleteWire inspected={inspected} />
    </Group>
  );
}

/**
 * The editor's Delete for the wire shown, the edge that was clicked, while the graph editor shows,
 * unlocked: a tap or a click deletes it, where there's no key to press. The focus goes on to
 * the next wire in the graph, else the one before, else the wire's source box.
 */
function DeleteWire({
  inspected,
}: {
  inspected: Extract<Inspected, { sourceNodeId: number }>;
}) {
  // ** global state ** //
  const editable = useDagboardContext((s) => s.wiresEditable);
  const edges = useDagboardContext((s) => s.edges);
  const removeEdge = useDagboardContext((s) => s.removeEdge);
  const inspect = useDagboardContext((s) => s.inspect);
  const nodesById = useDagboardContext((s) => s.nodesById);

  const { sourceNodeId, targetNodeId, edge: shown } = inspected;
  const edge =
    shown &&
    edges.find(
      (e) =>
        e.sourceNodeId === sourceNodeId &&
        e.targetNodeId === targetNodeId &&
        e.sourceVariableName === shown.sourceVariableName &&
        e.targetVariableName === shown.targetVariableName
    );
  if (!editable || !edge) {
    return null;
  }
  return (
    <Button
      size="compact-sm"
      variant="light"
      color="red"
      // Its whole word, beside a long title, at a phone's width
      style={{ flexShrink: 0 }}
      leftSection={<CustomIcon icon="tabler:trash" size="xs" />}
      // The focus goes where the keys' Delete on the wire takes it, rather than falling to the page
      // as the panel closes
      onClick={() => {
        const refocus = focusAfterWire(wireId(edge), `${sourceNodeId}`);
        flushSync(() => {
          removeEdge(edge);
          inspect(null);
        });
        refocus();
      }}
      aria-label={t('Delete the wire {name}', {
        name: wireLabel(
          nodeName(nodesById[sourceNodeId], sourceNodeId),
          edge.sourceVariableName,
          nodeName(nodesById[targetNodeId], targetNodeId),
          edge.targetVariableName
        ),
      })}
      data-tour="inspect-delete-wire"
    >
      {t('Delete')}
    </Button>
  );
}

/** "0.4s", or from a minute on as the run indicator says it, in the chosen formats */
function formatDuration(ms: number): string {
  return ms < 60_000
    ? numberFormat({
        style: 'unit',
        unit: 'second',
        unitDisplay: 'narrow',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(ms / 1000)
    : formatElapsed(ms);
}

/** The node's state, said in words, with how long it took from its run's start once it has one */
export function describeNodeState(
  state: NodeRunState | undefined,
  tookMs: number | undefined
): string {
  const took = tookMs !== undefined ? formatDuration(tookMs) : undefined;
  switch (state) {
    case undefined:
      return t('Not run yet');
    case 'queued':
      return t('Queued, waiting for its inputs');
    case 'running':
      return t('Running');
    case 'done':
      return took === undefined ? t('Done') : t('Done in {took}', { took });
    case 'failed':
      return took === undefined ? t('Failed') : t('Failed in {took}', { took });
    case 'cancelled':
      return t('Cancelled before it finished');
  }
}

/**
 * A wire's source and its state, in a line: a message for each state, so the state is in the case
 * its language writes it after the name, lowercase in English and German's nouns capitalised
 */
function describeSourceState(
  name: string,
  state: NodeRunState | undefined,
  tookMs: number | undefined
): string {
  const took = tookMs !== undefined ? formatDuration(tookMs) : undefined;
  switch (state) {
    case undefined:
      return t('Its source, {name}: not run yet', { name });
    case 'queued':
      return t('Its source, {name}: queued, waiting for its inputs', { name });
    case 'running':
      return t('Its source, {name}: running', { name });
    case 'done':
      return took === undefined
        ? t('Its source, {name}: done', { name })
        : t('Its source, {name}: done in {took}', { name, took });
    case 'failed':
      return took === undefined
        ? t('Its source, {name}: failed', { name })
        : t('Its source, {name}: failed in {took}', { name, took });
    case 'cancelled':
      return t('Its source, {name}: cancelled before it finished', { name });
  }
}

/** When a run gave a node its results, to the second, since runs come often */
function runTime(at: number): string {
  return dateTimeFormat({ dateStyle: 'medium', timeStyle: 'medium' }).format(
    at
  );
}

/** The drawer's first line: what it shows, and from which run */
function Intro({ children }: { children: string }) {
  return (
    <Text size="sm" c="dimmed" data-tour="inspect-intro">
      {children}
    </Text>
  );
}

function StateLine({ label, state }: { label: string; state: string }) {
  return (
    <Text size="sm" fw={500} data-tour="inspect-state" data-state={state}>
      {label}
    </Text>
  );
}

/** A section, with a line under its title that says what it shows */
function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Stack gap="xs" data-tour="inspect-section">
      <Stack gap={0}>
        <Text fw={600}>{title}</Text>
        <Text size="xs" c="dimmed">
          {description}
        </Text>
      </Stack>
      {children}
    </Stack>
  );
}

const OUTPUTS: Record<NodeType['type'], () => string> = {
  function: () => t('What it returned, which its wires carry on.'),
  inpWidget: () => t('The value set in it, which its wires carry to the bricks.'),
  vizWidget: () => t('What it gives the bricks wired to it, such as a selection.'),
};

function NodeDetails({ nodeId }: { nodeId: number }) {
  // ** global state ** //
  const node = useDagboardContext((s) => s.nodesById[nodeId]);
  const state = useDagboardContext((s) => s.nodeRunStates[nodeId]);
  const results = useDagboardContext((s) => s.resultsByNodeId[nodeId]);
  const inputs = useDagboardContext((s) => s.valuesByNodeId[nodeId]);
  const tookMs = useDagboardContext((s) => s.nodeRunMs[nodeId]);
  const ranAt = useDagboardContext((s) => s.nodeRunAt[nodeId]);
  const run = useDagboardContext((s) => s.run);

  if (node === undefined) {
    return <Text c="dimmed">{t("It's no longer on the dagboard.")}</Text>;
  }
  const name = nodeName(node, nodeId);
  const logs = results?.logs ?? [];
  return (
    <Stack gap="lg">
      <Intro>
        {ranAt === undefined
          ? t('How this box ran and the values that went in and out of it. It hasn’t run since the dagboard opened.')
          : t('How this box ran and the values that went in and out of it, in the dagboard’s last run of it, at {time}.', { time: runTime(ranAt) })}
      </Intro>
      <Section
        title={t('Last run')}
        description={t('Its state, and how long it took from the start of the run.')}
      >
        <StateLine
          label={describeNodeState(state, tookMs)}
          state={state ?? 'idle'}
        />
        {!results?.error && state === 'failed' && run?.errorMessage && (
          <Text size="sm" c="red">
            {t('Run failed: {error}', { error: run.errorMessage })}
          </Text>
        )}
      </Section>
      {results?.error && (
        <Section
          title={t('Error')}
          description={t('Why it failed, and where in its code.')}
        >
          <NodeError error={results.error} withAllDetails />
        </Section>
      )}
      {logs.length > 0 && (
        <Section
          title={t('Logs')}
          description={t('What its code printed as it ran, its errors in red.')}
        >
          <NodeLogs logs={logs} withTitle={false} />
        </Section>
      )}
      {node.outputs.length > 0 && !results?.error && (
        <Section title={t('Outputs')} description={OUTPUTS[node.type]()}>
          {results === undefined || results.values.length === 0 ? (
            <Missing nodeId={nodeId} state={state} />
          ) : (
            <Values values={results} baseName={name} />
          )}
        </Section>
      )}
      {node.type !== 'inpWidget' && node.inputs.length > 0 && (
        <Section
          title={t('Inputs')}
          description={t('What its wires brought it: the inputs’ values and the other bricks’ outputs.')}
        >
          {inputs === undefined || inputs.values.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t('None yet.')}
            </Text>
          ) : (
            <Values values={inputs} baseName={name} />
          )}
        </Section>
      )}
    </Stack>
  );
}

function Values({
  values,
  baseName,
}: {
  values: ErrorOrNamedVariableWithValues;
  baseName: string;
}) {
  return (
    <Stack gap="md">
      {values.values.map((variable) => (
        <Value key={variable.name} variable={variable} baseName={baseName} />
      ))}
    </Stack>
  );
}

/** A node's outputs that its run didn't return, as a run's `output_nodes` can leave out */
function Missing({
  nodeId,
  state,
}: {
  nodeId: number;
  state: NodeRunState | undefined;
}) {
  // ** global state ** //
  const readNodes = useDagboardContext((s) => s.readNodes);

  // ** local state ** //
  const [reading, setReading] = useState(false);
  const [stillMissing, setStillMissing] = useState(false);

  if (state === 'queued' || state === 'running') {
    return (
      <Text size="sm" c="dimmed">
        {t('They come once it’s done.')}
      </Text>
    );
  }
  // ** handlers ** //
  // From the computation that ran it, or by running it again with it added
  const read = async () => {
    setReading(true);
    try {
      const { resultsByNodeId } = await readNodes([nodeId]);
      setStillMissing(!resultsByNodeId[nodeId]?.values.length);
    } finally {
      setReading(false);
    }
  };

  return (
    <Stack gap={6} align="flex-start" data-tour="inspect-missing">
      <Text size="sm" c="dimmed">
        {stillMissing
          ? t('None yet: they come with the dagboard’s next run.')
          : t('This run didn’t return them.')}
      </Text>
      {!stillMissing && (
        <Button
          size="compact-sm"
          variant="light"
          loading={reading}
          onClick={read}
          data-tour="inspect-run-with-outputs"
        >
          {t('Run with this node’s outputs')}
        </Button>
      )}
    </Stack>
  );
}

function typeOf(variable: NamedVariable): string {
  return variable.container === 'scalar'
    ? variable.type
    : `${variable.container} of ${variable.type}`;
}

/** A value, with its type, a page of it if it's a big table, and its download */
function Value({
  variable,
  baseName,
}: {
  variable: NamedVariable;
  baseName: string;
}) {
  // ** local vars ** //
  const table = isTable(variable) ? variable.value : undefined;

  // ** local state ** //
  const [shownPage, setPage] = useState(0);
  // the table the page is of: a new run's value, or another output of the same name, opens at its
  // first page
  const [pageOf, setPageOf] = useState(table);
  if (pageOf !== table) {
    setPageOf(table);
    setPage(0);
  }

  // ** local vars ** //
  const rows = table ? rowCount(table) : 0;
  const pages = Math.max(1, Math.ceil(rows / PAGE_ROWS));
  // never past the last page
  const page = Math.min(shownPage, pages - 1);
  const shown = table
    ? ({ ...variable, value: tablePage(table, page) } as NamedVariable)
    : shownValue(variable);
  // a brick's only output has no name
  const label = variable.label || variable.name || t('Value');

  return (
    <Stack gap={6} data-tour="inspect-value" data-name={variable.name}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text size="sm" fw={500} truncate="end">
          {label}{' '}
          <Text span size="xs" c="dimmed" ff="monospace">
            {typeOf(variable)}
          </Text>
        </Text>
        <Button
          size="compact-xs"
          variant="subtle"
          leftSection={<CustomIcon icon="tabler:download" size="xs" />}
          onClick={() => downloadValue(variable, baseName)}
          aria-label={t('Download {name}', { name: label })}
        >
          {t('Download')}
        </Button>
      </Group>
      <FormField
        key={page}
        field={shown}
        value={shown.value}
        onChange={() => {}}
        readOnly
        withTypeHints
        sectionsDefaultClosed={false}
        styleProps={{ mah: 300 }}
        // in the table's accordion, so that collapsing it hides the pager too
        tableProps={{
          insetHeader: true,
          footer: table && pages > 1 && (
            <Group justify="space-between" wrap="nowrap" mt="xs">
              <Text size="xs" c="dimmed">
                {t('Rows {first}–{last} of {rows}', { first: page * PAGE_ROWS + 1, last: Math.min(rows, (page + 1) * PAGE_ROWS), rows })}
              </Text>
              <Pagination
                size="xs"
                total={pages}
                value={page + 1}
                onChange={(to) => setPage(to - 1)}
                aria-label={t('Pages of {name}', { name: label })}
              />
            </Group>
          ),
        }}
      />
      {!table && isCut(variable) && (
        <Text size="xs" c="dimmed">
          {t('Cut short: download it for the whole value.')}
        </Text>
      )}
    </Stack>
  );
}

/** A wire's value: for each of its edges, the source's output it carries */
function WireDetails({
  inspected,
}: {
  inspected: Extract<Inspected, { sourceNodeId: number }>;
}) {
  // ** global state ** //
  const { sourceNodeId, targetNodeId } = inspected;
  const edges = useDagboardContext((s) => s.edges);
  const source = useDagboardContext((s) => s.nodesById[sourceNodeId]);
  const target = useDagboardContext((s) => s.nodesById[targetNodeId]);
  const state = useDagboardContext((s) => s.nodeRunStates[sourceNodeId]);
  const results = useDagboardContext((s) => s.resultsByNodeId[sourceNodeId]);
  const tookMs = useDagboardContext((s) => s.nodeRunMs[sourceNodeId]);
  const ranAt = useDagboardContext((s) => s.nodeRunAt[sourceNodeId]);

  // ** local vars ** //
  const wireEdges = edges.filter(
    (edge) =>
      edge.sourceNodeId === sourceNodeId && edge.targetNodeId === targetNodeId
  );
  const tabOf = (edge: (typeof wireEdges)[number]) =>
    `${edge.sourceVariableName} → ${edge.targetVariableName}`;
  const first = inspected.edge
    ? `${inspected.edge.sourceVariableName} → ${inspected.edge.targetVariableName}`
    : undefined;

  // ** local state ** //
  const [tab, setTab] = useState<string | null>(
    first ?? (wireEdges[0] ? tabOf(wireEdges[0]) : null)
  );

  const wireState = wireStateOf(state);
  const baseName = nodeName(source, sourceNodeId);
  const valueOf = (edge: (typeof wireEdges)[number]) => {
    if (results === undefined || results.error) {
      return undefined;
    }
    return results.values.find((v) => v.name === edge.sourceVariableName);
  };
  const body = (edge: (typeof wireEdges)[number]) => {
    const variable = valueOf(edge);
    if (results?.error) {
      return (
        <Text size="sm" c="red">
          {t('Its source failed, so it carried nothing.')}
        </Text>
      );
    }
    return variable ? (
      <Value variable={variable} baseName={baseName} />
    ) : (
      <Missing nodeId={sourceNodeId} state={state} />
    );
  };

  return (
    <Stack gap="lg">
      <Intro>
        {ranAt === undefined
          ? t('The value this wire carries from {name}, which hasn’t run since the dagboard opened.', { name: baseName })
          : t('The value this wire carried from {name} in the dagboard’s last run of it, at {time}.', { name: baseName, time: runTime(ranAt) })}
      </Intro>
      <Section
        title={t('Last run')}
        description={t('Whether its value came through, from its source’s state.')}
      >
        <Stack gap={0}>
          <StateLine label={WIRE_STATE_LABELS[wireState]} state={wireState} />
          <Text size="xs" c="dimmed">
            {describeSourceState(baseName, state, tookMs)}
          </Text>
        </Stack>
      </Section>
      <Section
        title={t('Value')}
        description={t('The output of {name} that it carries to {target}.', { name: baseName, target: nodeName(target, targetNodeId) })}
      >
        {wireEdges.length === 0 ? (
          <Text size="sm" c="dimmed">
            {t("It's no longer on the dagboard.")}
          </Text>
        ) : wireEdges.length === 1 ? (
          body(wireEdges[0]!)
        ) : (
          <Tabs value={tab} onChange={setTab} keepMounted={false}>
            <Tabs.List>
              {wireEdges.map((edge) => (
                <Tabs.Tab key={tabOf(edge)} value={tabOf(edge)}>
                  {tabOf(edge)}
                </Tabs.Tab>
              ))}
            </Tabs.List>
            {wireEdges.map((edge) => (
              <Tabs.Panel key={tabOf(edge)} value={tabOf(edge)} pt="sm">
                {body(edge)}
              </Tabs.Panel>
            ))}
          </Tabs>
        )}
      </Section>
    </Stack>
  );
}

export default memo(InspectPanel);
