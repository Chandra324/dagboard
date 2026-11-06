import { forwardRef } from 'react';
import { SegmentedControl, type SegmentedControlProps } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import { useViewportSize } from '@mantine/hooks';

const useStyles = createStyles(() => ({
  responsiveSegmentedControl: {
    '& .mantine-SegmentedControl-label': {
      padding: 0,
      '& > span > div': {
        padding: 'var(--sc-padding)',
      },
    },
  },
}));

const sizes = ['xs', 'sm', 'md', 'lg', 'xl'];

const CustomSegmentedControl = forwardRef<
  HTMLDivElement,
  SegmentedControlProps
>(
  (
    { value, data, size: initSize = 'sm', onChange, disabled, readOnly },
    ref
  ) => {
    const { width } = useViewportSize();
    const { classes } = useStyles();
    const sizeIdx = sizes.indexOf(initSize);
    const size = width < 1200 && sizeIdx > 0 ? sizes[sizeIdx - 1] : initSize;

    return (
      <SegmentedControl
        value={value}
        data={data}
        size={size}
        onChange={onChange}
        ref={ref}
        className={classes.responsiveSegmentedControl}
        disabled={disabled}
        readOnly={readOnly}
      />
    );
  }
);
CustomSegmentedControl.displayName = 'CustomSegmentedControl';

export default CustomSegmentedControl;
