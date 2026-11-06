// The timings, over a 50 Mbit/s link with 40 ms RTT: a sample shown, from its link on
// a first visit, within 2 s, and Python ready within 15 s on a first visit and 4 s at the
// median of repeat visits, after the Service Worker has the release (3 s before then). Python
// is ready when the sample's first brick has answered, which starts a worker:
// the run indicator then counts more nodes, or bricks as the app says, done than
// the sample's inputs. Each is timed from the navigation. The test reports them; with --budgets
// (run.ts), Chromium and WebKit fail when one is over, and Firefox still only reports. It runs
// without Playwright's trace, which records the page as it goes: in Chromium, a repeat visit took
// 0.5 to 1 s longer with it.
import { SAMPLES } from '@microquant/samples';
import { readDagboard } from '@microquant/samples/dagboards';
import type { BrowserContext } from '@playwright/test';
import { computed, expect, failsOverBudget, test, waitForCached } from './fixtures.ts';

test.use({ trace: 'off' });

const LINK = { mbps: 50, rttMs: 40 };
const BUDGETS_MS = { sampleShown: 2_000, firstVisitPython: 15_000, repeatVisitPython: 4_000 };
const REPEAT_VISITS = 3;
const SAMPLE = 'prices-and-indicators';

interface Marks {
  shown?: number;
  python?: number;
}

declare global {
  interface Window {
    e2eMarks?: Marks;
  }
}

/** The sample's inputs: its nodes with no brick and no arc into them, done as soon as a run starts. */
function inputCount(file: string): number {
  const { dag } = readDagboard(SAMPLES.find((sample) => sample.file === file)!);
  const targets = new Set(dag?.arcs?.map((arc) => String(arc.target?.nodeId)));
  return Object.entries(dag?.nodes ?? {}).filter(([id, node]) => node.function === undefined && !targets.has(id)).length;
}

/** Marks, from the navigation, when the page shows the sample's snapshot and when Python has answered. */
async function markTimings(context: BrowserContext, inputs: number) {
  await context.addInitScript((inputs) => {
    const marks: Marks = {};
    window.e2eMarks = marks;
    new MutationObserver(() => {
      const now = performance.now();
      if (marks.shown === undefined && document.getElementById('snapshot-shown')) marks.shown = now;
      const run = /(\d+) of \d+ (?:nodes|bricks)/.exec(document.querySelector('[data-tour="dagboard-run-indicator"]')?.textContent ?? '');
      if (marks.python === undefined && run && Number(run[1]) > inputs) marks.python = now;
    }).observe(document, { subtree: true, childList: true, characterData: true });
  }, inputs);
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)]! + sorted[Math.ceil((sorted.length - 1) / 2)]!) / 2;
};

test('a sample shows within 2 s, and Python is ready within 15 s on a first visit and 4 s on a repeat', async ({ newContext, server, browserName }, testInfo) => {
  // Four visits that each compute the sample, which takes WebKit more than the usual timeout
  test.slow();
  server.link = LINK;
  const context = await newContext();
  await markTimings(context, inputCount(SAMPLE));
  const visit = async () => {
    const page = await context.newPage();
    await page.goto(`/samples/${SAMPLE}`);
    await page.waitForFunction(() => window.e2eMarks?.python !== undefined, null, { timeout: 120_000 });
    const marks = (await page.evaluate(() => window.e2eMarks))!;
    return { page, shownMs: Math.round(marks.shown!), pythonMs: Math.round(marks.python!) };
  };

  server.sent(true);
  const first = await visit();
  const firstVisitMiB = Math.round((server.sent().reduce((n, { bytes }) => n + bytes, 0) / 2 ** 20) * 100) / 100;
  // Before the waits that can fail
  console.log(`The first visit in ${browserName}: ${JSON.stringify({ shownMs: first.shownMs, pythonMs: first.pythonMs, sentMiB: firstVisitMiB })}`);
  await computed(first.page);
  await waitForCached(first.page);
  await first.page.close();
  const repeats = [];
  for (let i = 0; i < REPEAT_VISITS; i++) {
    const repeat = await visit();
    repeats.push({ shownMs: repeat.shownMs, pythonMs: repeat.pythonMs });
    await computed(repeat.page);
    await repeat.page.close();
  }

  const timings = {
    browser: browserName,
    link: LINK,
    firstVisit: { shownMs: first.shownMs, pythonMs: first.pythonMs, sentMiB: firstVisitMiB },
    repeatVisits: repeats,
    repeatVisitPythonMs: median(repeats.map((repeat) => repeat.pythonMs)),
  };
  const over = {
    sampleShown: timings.firstVisit.shownMs > BUDGETS_MS.sampleShown,
    firstVisitPython: timings.firstVisit.pythonMs > BUDGETS_MS.firstVisitPython,
    repeatVisitPython: timings.repeatVisitPythonMs > BUDGETS_MS.repeatVisitPython,
  };
  console.log(`Timings in ${browserName}: ${JSON.stringify({ ...timings, budgetsMs: BUDGETS_MS, over })}`);
  await testInfo.attach('timings', { body: JSON.stringify({ ...timings, budgetsMs: BUDGETS_MS, over }, null, 1), contentType: 'application/json' });
  if (failsOverBudget(browserName)) {
    expect.soft(timings.firstVisit.shownMs, 'a sample shown').toBeLessThanOrEqual(BUDGETS_MS.sampleShown);
    expect.soft(timings.firstVisit.pythonMs, 'Python ready on a first visit').toBeLessThanOrEqual(BUDGETS_MS.firstVisitPython);
    expect.soft(timings.repeatVisitPythonMs, 'Python ready on a repeat visit, at the median').toBeLessThanOrEqual(BUDGETS_MS.repeatVisitPython);
  }
});
