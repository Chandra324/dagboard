import { t } from '@microquant/model/core/i18n/locale';
import {
  Box,
  Skeleton,
  useComputedColorScheme,
  useMantineTheme,
} from '@mantine/core';

// Where the boxes sit, in percent of the placeholder's width and height: in three columns, as a
// dagboard's inputs, bricks and charts run from left to right
const BOXES = [
  { x: 6, y: 22 },
  { x: 6, y: 58 },
  { x: 38, y: 12 },
  { x: 38, y: 42 },
  { x: 38, y: 72 },
  { x: 70, y: 26 },
  { x: 70, y: 60 },
];

/**
 * The graph's placeholder, while its code loads or while the toolbar's press that shows it
 * waits for its frame: the graph's canvas, with its lines, and gray boxes where its nodes go.
 */
export default function GraphSkeleton({
  compact = false,
}: {
  compact?: boolean;
}) {
  // ** global state ** //
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme();

  // ** local vars ** //
  // The graph's Background's lines, 24 px apart
  const line =
    (colorScheme == 'dark' && theme.colors.gray[9]) || theme.colors.gray[1];

  return (
    <Box
      pos="absolute"
      inset={0}
      role="status"
      aria-busy
      aria-label={t('Loading the graph')}
      data-tour="dagboard-graph-skeleton"
      style={{
        overflow: 'hidden',
        zIndex: 1,
        backgroundColor: 'var(--mantine-color-body)',
        backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`,
        backgroundSize: '24px 24px',
      }}
    >
      {BOXES.map(({ x, y }) => (
        <Skeleton
          key={`${x}-${y}`}
          pos="absolute"
          left={`${x}%`}
          top={`${y}%`}
          w={compact ? 112 : 176}
          h={compact ? 32 : 64}
          radius="md"
        />
      ))}
    </Box>
  );
}
