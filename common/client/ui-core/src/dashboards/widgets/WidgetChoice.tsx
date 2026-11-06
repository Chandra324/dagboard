import { useId } from 'react';
import { Card, Center, rem, Stack, Text, UnstyledButton } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import type { WidgetSource } from './widgetRegistry.ts';
import { WidgetSourceLabel } from './WidgetSourceLabel.tsx';

const useStyles = createStyles((theme, _, u) => ({
  card: {
    [u.dark]: {
      border: `${rem(1)} solid ${theme.colors.dark[5]}`,
      backgroundColor: theme.colors.gray[9],
    },
    [u.light]: {
      border: `${rem(1)} solid ${theme.colors.gray[1]}`,
      backgroundColor: theme.colors.gray[1],
    },

    cursor: 'pointer',
    height: '100%',
    width: '100%',
  },
}));

/**
 * A widget's card in the Input and Viz Brick choosers: a button named by the widget, which says
 * where it comes from, so a keyboard reaches and picks it with Enter or Space.
 */
export function WidgetChoice({
  name,
  icon,
  source,
  onPick,
}: {
  name: string;
  icon: string;
  source?: WidgetSource;
  onPick: () => void;
}) {
  const { classes } = useStyles();
  const id = useId();
  return (
    <Card
      // The card's look on a button, with its focus ring
      renderRoot={(props) => <UnstyledButton {...props} />}
      className={classes.card}
      onClick={onPick}
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-source`}
      data-tour={`input-widget-card-${name.toLowerCase().split(' ').join('-')}`}
    >
      <Stack>
        <Center>
          <CustomIcon icon={icon} />
        </Center>
        <Center>
          {/* A long name wraps inside the card rather than running past its edges */}
          <Text
            id={`${id}-name`}
            sx={{ textAlign: 'center' }}
            style={{ overflowWrap: 'anywhere' }}
          >
            {name}
          </Text>
        </Center>
        <WidgetSourceLabel id={`${id}-source`} source={source} />
      </Stack>
    </Card>
  );
}
