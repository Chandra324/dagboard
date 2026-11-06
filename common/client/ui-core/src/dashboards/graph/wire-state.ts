import { t } from '@microquant/model/core/i18n/locale';
import type { NodeRunState } from '../providers/DagboardProvider/utils/runProgress.ts';

// Kept apart from the graph, so that the run details panel, which the dagboard shows without the
// graph too, doesn't pull the graph out of its chunk

/**
 * A wire's run state: its source's, whose value it carries, or `idle` while the source
 * hasn't run, or was cancelled before it finished
 */
export type WireState = 'queued' | 'running' | 'done' | 'failed' | 'idle';

export const WIRE_STATE_LABELS: Record<WireState, string> = {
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
  get idle() {
    return t('Not run');
  },
};

export function wireStateOf(source: NodeRunState | undefined): WireState {
  return source === undefined || source === 'cancelled' ? 'idle' : source;
}

const STROKES: Record<WireState, string> = {
  queued: 'var(--mantine-color-gray-5)',
  running: 'var(--mantine-color-orange-6)',
  done: 'var(--mantine-color-green-6)',
  failed: 'var(--mantine-color-red-6)',
  idle: 'var(--mantine-color-gray-5)',
};

/**
 * How a wire in `state` draws: dashed and moving while its source waits or runs, as before, and
 * solid once it's done, in green, failed, in red and wider, or while it hasn't run, in gray
 */
export function wireLook(state: WireState) {
  return {
    animated: state === 'queued' || state === 'running',
    style: {
      strokeWidth: state === 'failed' ? 3 : 2,
      stroke: STROKES[state],
    },
  };
}
