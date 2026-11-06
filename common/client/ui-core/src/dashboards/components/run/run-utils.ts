import { formatLocale, numberFormat, t } from '@microquant/model/core/i18n/locale';
import { useEffect, useState } from 'react';

import { useShellSlotsIfAny } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import type { DagboardRun } from '../../providers/DagboardProvider/DagboardProvider.tsx';
import type { NodeRunState } from '../../providers/DagboardProvider/utils/runProgress.ts';

/** How long a run must take before the dagboard shows it, so quick runs don't flash */
export const RUN_INDICATOR_DELAY_MS = 1000;

export const RUN_STATE_LABELS: Record<NodeRunState, string> = {
  get queued() {
    return t('Queued');
  },
  get running() {
    return t('Running');
  },
  get done() {
    return t('Done');
  },
  get failed() {
    return t('Failed');
  },
  get cancelled() {
    return t('Cancelled');
  },
};

/** A whole number of `unit`, in the chosen formats, as narrow as they write it: "7s", "7 Sek." */
const inUnit = (unit: 'minute' | 'second', value: number, minimumIntegerDigits = 1) =>
  numberFormat({ style: 'unit', unit, unitDisplay: 'narrow', minimumIntegerDigits }).format(value);

/**
 * "7s", or "2m 05s" from a minute on, in the chosen formats, such as German's "2 Min. 05 Sek.": the
 * seconds keep two digits from a minute on, so a ticking timer keeps its width.
 */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) {
    return inUnit('second', seconds);
  }
  return new Intl.ListFormat(formatLocale(), { type: 'unit', style: 'narrow' }).format([
    inUnit('minute', Math.floor(seconds / 60)),
    inUnit('second', seconds % 60, 2),
  ]);
}

/** What a run counts, as the indicator and the run panel say it */
type RunNoun = 'nodes' | 'bricks';

/**
 * "bricks" in an edition whose shell asks for the dagboard's toolbar, as dagboard.ai's canvas says
 * it, where every node is an Input, Logic or Viz Brick, and "nodes" otherwise, as in studio
 */
export function useRunNoun(): RunNoun {
  const { dagboardToolbar = false } = useShellSlotsIfAny();
  return dagboardToolbar ? 'bricks' : 'nodes';
}

/** The run's progress, as the indicator and the run panel say it */
export function describeRun(
  run: DagboardRun,
  now: number,
  noun: RunNoun = 'nodes'
): string {
  const elapsed = formatElapsed((run.endedAt ?? now) - run.startedAt);
  const counts = { done: run.doneCount, count: run.nodeCount, noun };
  const progress =
    run.failedCount > 0
      ? t('{done} of {count, plural, one {# {noun, select, bricks {brick} other {node}}} other {# {noun, select, bricks {bricks} other {nodes}}}} done, {failed} failed', { ...counts, failed: run.failedCount })
      : t('{done} of {count, plural, one {# {noun, select, bricks {brick} other {node}}} other {# {noun, select, bricks {bricks} other {nodes}}}} done', counts);
  switch (run.outcome) {
    case undefined:
      return t('Running for {elapsed}: {progress}', { elapsed, progress });
    case 'done':
      return t('Finished in {elapsed}: {progress}', { elapsed, progress });
    case 'cancelled':
      return t('Cancelled after {elapsed}: {progress}', { elapsed, progress });
    case 'failed':
      return t('Failed after {elapsed}: {error}', { elapsed, error: run.errorMessage ?? '' });
  }
}

/** The time now, ticking while `ticking` is true */
export function useNow(ticking: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) {
      return;
    }
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(interval);
  }, [ticking, intervalMs]);
  return now;
}
