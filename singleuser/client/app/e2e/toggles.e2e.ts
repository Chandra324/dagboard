// The toolbar's Edit and Graph on a big dagboard: the page's re-render for a new view takes a
// few hundred ms, most of it the charts drawn again at their new size, so the press paints first.
// The dagboard is Euro exchange rates three times over, 30 nodes and its 9 charts in one tab, opened
// as the sample is. Each switch is timed from the click: the frame that shows the button's new state,
// the one that shows the view's placeholder, where it has one, and the one that shows the view. The
// press must show within 100 ms and the view within its budget, in Chromium, as the issue measures
// them. The test reports the numbers, and runs without Playwright's trace, which records the page as
// it goes (timings.e2e.ts).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import { SAMPLES } from '@microquant/samples';
import { dagboardFile, dagboardText, packSample, readDagboard, snapshotFile } from '@microquant/samples/pack';
import type { Page } from '@playwright/test';
import { computed, expect, openSample, test } from './fixtures.ts';

test.use({ trace: 'off' });

const PRESS_MS = 100;
const VIEW_MS = 2_000;
const SAMPLE = SAMPLES.find((sample) => sample.file === 'euro-exchange-rates')!;
const COPIES = 3;
// Each copy's node ids are the sample's plus this many times the copy's number
const OFFSET = 100;

type Json = Record<string, unknown>;

/**
 * The sample's dagboard and snapshot, `COPIES` times over, written to `folder` as the library's
 * samples and the snapshots are: each copy's nodes, arcs and default values with their ids moved,
 * its input with the dagboard's inputs, and its panels in the first tab, after the sample's, each
 * with the copy's number after its title.
 */
function copied(folder: string): void {
  const dagboard = readDagboard(SAMPLE) as unknown as Json & {
    dag: { nodes: Record<string, unknown>; arcs: { source: { nodeId: number }; target: { nodeId: number } }[] };
    inputPanel: { inputWidgets: { widget: Json & { id: number; label: string } }[] };
    tabs: { outputPanels: (Json & { title: string; visualizationWidgets: { widget: Json & { id: number } }[] })[] }[];
    defaultValues: Record<string, unknown>;
  };
  const snapshot = JSON.parse(readFileSync(snapshotFile(SAMPLE), 'utf8')) as { results: (Json & { id: number })[] };
  const { dag, inputPanel, tabs, defaultValues } = structuredClone(dagboard);
  for (let copy = 1; copy < COPIES; copy++) {
    const moved = (id: number) => id + copy * OFFSET;
    for (const [id, node] of Object.entries(dag.nodes)) {
      dagboard.dag.nodes[moved(Number(id))] = structuredClone(node);
    }
    for (const { source, target } of dag.arcs) {
      dagboard.dag.arcs.push({ source: { ...source, nodeId: moved(source.nodeId) }, target: { ...target, nodeId: moved(target.nodeId) } });
    }
    for (const { widget } of inputPanel.inputWidgets) {
      dagboard.inputPanel.inputWidgets.push({ widget: { ...widget, id: moved(widget.id), label: `${widget.label} ${copy + 1}` } });
    }
    for (const panel of tabs[0]!.outputPanels) {
      dagboard.tabs[0]!.outputPanels.push({
        ...structuredClone(panel),
        title: `${panel.title} ${copy + 1}`,
        visualizationWidgets: panel.visualizationWidgets.map((viz) => ({ ...structuredClone(viz), widget: { ...viz.widget, id: moved(viz.widget.id) } })),
      });
    }
    for (const [id, value] of Object.entries(defaultValues)) {
      dagboard.defaultValues[moved(Number(id))] = structuredClone(value);
    }
    snapshot.results.push(...snapshot.results.filter(({ id }) => id < OFFSET).map((result) => ({ ...structuredClone(result), id: moved(result.id) })));
  }
  mkdirSync(join(folder, 'dagboards'), { recursive: true });
  mkdirSync(join(folder, 'snapshots'), { recursive: true });
  writeFileSync(dagboardFile(SAMPLE, folder), dagboardText(SAMPLE, dagboard as DagboardJson));
  writeFileSync(snapshotFile(SAMPLE, folder), JSON.stringify(snapshot));
}

/** What shows the view: an element there, or gone, or there and hidden, or in sight with another inside */
type Ready = { present: string } | { absent: string } | { hidden: string } | { visible: string; inside: string };

/** A switch's frames, in ms from the click: the button's new state, the view's placeholder and the view */
interface Timing {
  pressedMs?: number;
  placeholderMs?: number;
  viewMs?: number;
}

/**
 * Clicks `target`, as a pointer does, and times the frames from the click until `view` holds: the
 * first that shows `button`'s aria-pressed as `pressed`, the first that shows `placeholder`, if given,
 * and the first where `view` holds. A frame's callback runs before it paints.
 */
async function time(page: Page, target: string, button: string, pressed: boolean, view: Ready, placeholder?: string): Promise<Timing> {
  return page.evaluate(
    ({ target, button, pressed, view, placeholder }) =>
      new Promise<Timing>((resolve) => {
        const timing: Timing = {};
        const holds = (ready: Ready) => {
          if ('present' in ready) return document.querySelector(ready.present) !== null;
          if ('absent' in ready) return document.querySelector(ready.absent) === null;
          if ('hidden' in ready) {
            const found = document.querySelector(ready.hidden);
            return found !== null && getComputedStyle(found).visibility === 'hidden';
          }
          const found = document.querySelector(ready.visible);
          return found !== null && getComputedStyle(found).visibility !== 'hidden' && found.querySelector(ready.inside) !== null;
        };
        const element = document.querySelector<HTMLElement>(target)!;
        const start = performance.now();
        const since = () => Math.round(performance.now() - start);
        const pointer = { bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1 };
        element.dispatchEvent(new PointerEvent('pointerdown', pointer));
        element.dispatchEvent(new MouseEvent('mousedown', pointer));
        element.dispatchEvent(new PointerEvent('pointerup', pointer));
        element.dispatchEvent(new MouseEvent('mouseup', pointer));
        element.click();
        const frame = () => {
          if (timing.pressedMs === undefined && document.querySelector(button)?.getAttribute('aria-pressed') === String(pressed)) {
            timing.pressedMs = since();
          }
          if (placeholder !== undefined && timing.placeholderMs === undefined && document.querySelector(placeholder) !== null) {
            timing.placeholderMs = since();
          }
          if (holds(view)) {
            timing.viewMs = since();
            resolve(timing);
          } else if (since() > 20_000) {
            resolve(timing);
          } else {
            requestAnimationFrame(frame);
          }
        };
        requestAnimationFrame(frame);
      }),
    { target, button, pressed, view, placeholder },
  );
}

const EDIT = '[data-tour="dagboard-toolbar-edit"]';
const GRAPH = '[data-tour="dagboard-toolbar-graph"]';
// The graph's control, which expands the split's graph
const EXPAND = '[data-tour="dagboard-graph-expand"]';
// A view that's off stays mounted, out of sight (GraphSplit)
const PANE = '[data-tour="dagboard-graph-pane"]';
const EDIT_ON: Ready = { present: '[data-tour="dagboard-add-floating"]' };
const EDIT_OFF: Ready = { absent: '[data-tour="dagboard-add-floating"]' };
// The pane's visibility tells, which the graph's boxes take, once one is inside
const GRAPH_SHOWN: Ready = { visible: PANE, inside: '[data-box-place]' };
const GRAPH_HIDDEN: Ready = { hidden: PANE };
const DAGBOARD_HIDDEN: Ready = { hidden: '[data-tour="dagboard-pane"]' };
const EDIT_PLACEHOLDER = '[data-tour="dagboard-edit-skeleton"]';
const GRAPH_PLACEHOLDER = '[data-tour="dagboard-graph-skeleton"]';

test("on a dagboard of 30 nodes, Edit and Graph show their press within 100 ms, with a placeholder of the view to come, and the view within 2 s, with the graph's code fetched before", async ({ newContext, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', "The issue's budgets are Chromium's");
  // The bundle in the sample's place, which the page fetches itself, with no Service Worker in between
  const folder = testInfo.outputPath('thirty-nodes');
  copied(folder);
  const bundle = Buffer.from(packSample(SAMPLE, 'e2e', folder, folder));
  const context = await newContext({ serviceWorkers: 'block' });
  await context.route(
    (url) => url.pathname.startsWith(`/samples/${SAMPLE.file}`) && url.pathname.endsWith('.zip'),
    (route) => route.fulfill({ body: bundle, contentType: 'application/zip' }),
  );
  const page = await context.newPage();
  await openSample(page, SAMPLE.file);
  await computed(page);
  const untouched = await page.evaluate(() => performance.now());
  await page.locator('[data-tip-set="dagboard-view"]').getByRole('button', { name: 'Got it' }).click();
  const settle = () => page.waitForTimeout(800);
  // Edit's tips, which point at the toolbar, once it has shown them
  const editTips = page.locator('[data-tip-set] button:has-text("Got it")');
  // Graph, a toggle, opens the split or goes back to the dagboard, and the graph's control expands
  // the split's graph
  const view = async (to: 'split' | 'dagboard' | 'graph') => {
    const shown = { dagboard: GRAPH_HIDDEN, split: GRAPH_SHOWN, graph: DAGBOARD_HIDDEN }[to];
    if (to === 'graph') {
      return time(page, EXPAND, EXPAND, true, shown);
    }
    return time(page, GRAPH, GRAPH, to === 'split', shown, to === 'split' ? GRAPH_PLACEHOLDER : undefined);
  };

  const timings: Record<string, Timing> = {};
  await settle();
  timings.editOn = await time(page, EDIT, EDIT, true, EDIT_ON, EDIT_PLACEHOLDER);
  await settle();
  if (await editTips.count()) await editTips.first().click();
  timings.editOff = await time(page, EDIT, EDIT, false, EDIT_OFF);
  await settle();
  timings.split = await view('split');
  await settle();
  timings.dagboard = await view('dagboard');
  await settle();
  timings.splitAgain = await view('split');
  await settle();
  timings.editOnInSplit = await time(page, EDIT, EDIT, true, { present: '[aria-label="Edit node"]' });
  await settle();
  if (await editTips.count()) await editTips.first().click();
  timings.editOffInSplit = await time(page, EDIT, EDIT, false, { absent: '[aria-label="Edit node"]' });
  await settle();
  timings.graphAlone = await view('graph');
  console.log(`Toggles on ${COPIES * 10} nodes in ${browserName}: ${JSON.stringify(timings)}`);
  await testInfo.attach('timings', { body: JSON.stringify({ timings, budgetsMs: { press: PRESS_MS, view: VIEW_MS } }, null, 1), contentType: 'application/json' });

  for (const [name, timing] of Object.entries(timings)) {
    expect.soft(timing.pressedMs, `${name}: the press`).toBeLessThanOrEqual(PRESS_MS);
    expect.soft(timing.viewMs, `${name}: the view`).toBeLessThanOrEqual(VIEW_MS);
  }
  // The placeholders, in the press's frame, where a view comes that the page doesn't show yet
  expect.soft(timings.editOn.placeholderMs, "edit mode's placeholder").toBeLessThanOrEqual(PRESS_MS);
  expect.soft(timings.split.placeholderMs, "the graph's placeholder").toBeLessThanOrEqual(PRESS_MS);
  // The graph's code, fetched once, in idle time once the dagboard had computed, before the pointer
  // reached the toolbar
  const graphCode = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter(({ name }) => /\/DashboardGraph-[\w-]+\.js$/.test(name))
      .map(({ startTime }) => startTime),
  );
  expect(graphCode, "the graph's code, fetched once").toHaveLength(1);
  expect(graphCode[0], "the graph's code, fetched before the toolbar's first use").toBeLessThan(untouched);
});
