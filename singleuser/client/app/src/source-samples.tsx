// The rows of the samples of the sources the user added, under the welcome's tiles and the
// home's row, which SampleCards.tsx's SourceSamples loads once a source lists samples. A chip opens
// the source's dagboard as the source's dagboards open, so an untrusted source's runs in its own
// hosts, read-only.
import { Button, Group, Stack, Text } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import { chartIcon } from '@microquant/app-shell/home/cards.tsx';
import { useSampleChipStyles } from '@microquant/app-shell/home/SamplesRow.tsx';
import type { Source } from '@microquant/contracts/sources';
import { HOME_CHIPS } from '@microquant/samples';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { Link } from '@tanstack/react-router';
import { sourceSampleDagboard } from './samples.ts';

// A source's name before its chips, as the home's row names its samples
const useSourceStyles = createStyles((_theme, _params, u) => ({
  label: {
    margin: 0,
    padding: '0 4px 0 2px',
    fontFamily: 'var(--mantine-font-family-monospace)',
    fontSize: 11,
    fontWeight: 400,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    overflowWrap: 'anywhere',
    [u.light]: { color: '#6B7D84' },
    [u.dark]: { color: 'var(--mantine-color-dark-2)' },
  },
}));

/**
 * A row for each of `sources`: its name, where it is as the name's tooltip, and a chip for each of
 * its first samples, as many as the home's row has, with its line as its tooltip and its
 * chart's icon, which opens the source's dagboard.
 */
export function SourceRows({ sources }: { sources: Source[] }) {
  const { classes } = useSourceStyles();
  const { classes: chips } = useSampleChipStyles();
  return (
    <Stack gap={8}>
      {sources.map((source) => (
        <Group key={source.namespace} component="section" aria-label={source.title} gap={8} align="center" data-testid="source-samples">
          <Text component="h3" className={classes.label} title={source.location ?? source.namespace}>
            {source.title}
          </Text>
          {source.samples!.slice(0, HOME_CHIPS).map((sample) => (
            <Button
              key={sample.id}
              component={Link}
              {...sourceSampleDagboard(source, sample)}
              title={sample.line}
              variant="default"
              radius="xl"
              className={chips.chip}
              leftSection={<CustomIconWrapper icon={chartIcon(undefined)} size="xs" className={chips.chipIcon} />}
              data-testid="source-sample"
            >
              {sample.id}
            </Button>
          ))}
        </Group>
      ))}
    </Stack>
  );
}
