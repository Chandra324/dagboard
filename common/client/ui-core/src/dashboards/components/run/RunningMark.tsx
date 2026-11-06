import { t } from '@microquant/model/core/i18n/locale';
import { Box, Group, Indicator, Text } from '@mantine/core';

import { brickNameOf } from '../../../functions/utils/fn-utils.ts';
import { useDagboardContext } from '../../providers/DagboardProvider/DagboardProvider.tsx';

/**
 * What runs is amber: the edition's own amber where its theme sets one, as the app's does,
 * else Mantine's orange
 */
export const AMBER_TEXT =
  'var(--app-amber-text, var(--mantine-color-orange-light-color))';
export const AMBER_LIGHT =
  'var(--app-amber-light, var(--mantine-color-orange-light))';

/** The amber dot that pulses beside what runs, as dagboard.ai's canvas draws it */
export function RunningDot({ size = 7 }: { size?: number }) {
  return (
    <Indicator
      processing
      inline
      color="orange"
      size={size}
      position="middle-center"
      zIndex={0}
      aria-hidden
      style={{ flexShrink: 0 }}
    >
      <Box w={size} h={size} />
    </Indicator>
  );
}

/**
 * Says what a widget waits on while its bricks run, in its top corner, as dagboard.ai's canvas
 * draws it: "forecast() running", for one of the bricks that feed it while it runs, else
 * "queued" while one waits to
 */
export function RunningMark({
  nodeId,
  corner = 'right',
}: {
  nodeId: number;
  /** The widget's top corner that holds the mark */
  corner?: 'left' | 'right';
}) {
  // The brick that runs, or "queued", as a string, so the mark renders again only when it changes
  const waitsOn = useDagboardContext((s) => {
    let queued = false;
    for (const edge of s.edges) {
      const source = s.nodesById[edge.sourceNodeId];
      if (edge.targetNodeId !== nodeId || source?.type !== 'function') {
        continue;
      }
      const state = s.nodeRunStates[edge.sourceNodeId];
      if (state === 'running') {
        return `running ${source.functionId}`;
      }
      queued ||= state === 'queued';
    }
    return queued ? 'queued' : undefined;
  });

  if (waitsOn === undefined) {
    return null;
  }

  const running = waitsOn !== 'queued';
  const functionId = waitsOn.slice('running '.length);
  return (
    <Group
      gap={6}
      wrap="nowrap"
      style={{ position: 'absolute', top: 10, [corner]: 12, zIndex: 201 }}
      className="display-none-during-browser-print"
      data-tour={`running-${nodeId}`}
    >
      {running && <RunningDot size={6} />}
      <Text
        ff="monospace"
        fz={12}
        c={running ? AMBER_TEXT : 'dimmed'}
        style={{ whiteSpace: 'nowrap' }}
      >
        {running ? t('{brick}() running', { brick: brickNameOf(functionId).name }) : t('queued')}
      </Text>
    </Group>
  );
}
