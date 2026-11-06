import { forwardRef, type Ref } from 'react';
import {
  Stack,
  useMantineTheme,
  type MantineSize,
  type StackProps,
} from '@mantine/core';

import type {
  ClampOffsetObject,
  CustomLayoutComponentProps,
  CustomPaddings,
  CustomSpacing,
} from '../../dashboards/types/CustomLayoutComponentTypes.ts';
import { getCappedCssSize } from '../utils/common-theme-helpers-util.ts';

export const CustomStack = forwardRef<
  HTMLDivElement,
  StackProps & CustomLayoutComponentProps & CustomSpacing & CustomPaddings
>(
  (
    {
      children,
      spacing = 'md',
      p,
      px,
      py,
      pb,
      pt,
      pl,
      pr,
      clamped = false,
      clampOffset = 0,
      ...rest
    },
    ref: Ref<HTMLDivElement>
  ) => {
    const theme = useMantineTheme();

    const getCappedProp = (
      prop: keyof ClampOffsetObject,
      sizeProp: MantineSize | undefined
    ) => {
      const sideOffset =
        typeof clampOffset === 'number'
          ? clampOffset
          : prop in clampOffset
            ? clampOffset[prop]
            : 0;
      return sizeProp
        ? getCappedCssSize(sizeProp, theme, clamped, sideOffset)
        : sizeProp;
    };

    const cappedSizes = {
      gap: getCappedProp('spacing', spacing),
      p: getCappedProp('p', p),
      px: getCappedProp('px', px),
      py: getCappedProp('py', py),
      pb: getCappedProp('pb', pb),
      pt: getCappedProp('pt', pt),
      pl: getCappedProp('pl', pl),
      pr: getCappedProp('pr', pr),
    };

    return (
      <Stack {...rest} ref={ref} {...cappedSizes}>
        {children}
      </Stack>
    );
  }
);
CustomStack.displayName = 'CustomStack';
