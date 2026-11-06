import {
  forwardRef,
  type LegacyRef,
  type RefAttributes,
  type SVGProps,
} from 'react';
import { Icon, type IconifyIcon } from '@iconify/react';
import { Box, type BoxProps } from '@mantine/core';
import { createStyles, type EmotionSx } from '@mantine/emotion';

// used to mock Iconifgy's internal IconRef type
declare type IconRef = RefAttributes<SVGSVGElement>;

export interface CustomIconProps extends SVGProps<SVGSVGElement> {
  icon: IconifyIcon | string;
  size?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl' | 'xxxl';
  fill?: string;
}

type CustomIconWrapperProps = CustomIconProps & BoxProps & { sx?: EmotionSx };

export const iconSizeMap: Record<
  NonNullable<CustomIconProps['size']>,
  string
> = {
  xxs: '0.875rem',
  xs: '1rem',
  sm: '1.125rem',
  md: '1.5rem',
  lg: '1.75rem',
  xl: '2.5rem',
  xxl: '3rem',
  xxxl: '3.8rem',
};

const useStyles = createStyles(() => ({
  xxs: { fontSize: iconSizeMap.xxs },
  xs: { fontSize: iconSizeMap.xs },
  sm: { fontSize: iconSizeMap.sm },
  md: { fontSize: iconSizeMap.md },
  lg: { fontSize: iconSizeMap.lg },
  xl: { fontSize: iconSizeMap.xl },
  xxl: { fontSize: iconSizeMap.xxl },
  xxxl: { fontSize: iconSizeMap.xxxl },
}));

// wrap return <Box component={customIcon} ...otherProps /> must be backwards compatible
const CustomIconWrapper = forwardRef<SVGSVGElement, CustomIconWrapperProps>(
  ({ icon, style, size = 'md', className, color, fill, sx }, ref) => {
    return (
      <Box
        component={CustomIcon}
        icon={icon}
        style={{ pointerEvents: 'none', ...style }}
        sz={size}
        className={className}
        color={color}
        ref={ref}
        sx={
          ((theme, u) => ({
            ...(typeof sx === 'function' ? sx(theme, u) : sx),
            ...{ '& path': { fill } },
          })) as EmotionSx
        }
      />
    );
  }
);
CustomIconWrapper.displayName = 'CustomIconWrapper';

/**
 * This component is a wrapper around iconify's Icon component.
 * The purpose of this component is to 1) make it easier to manage similar icons and 2) to optimize icons in the future (ie. remap to specific svg elements instead of calling the API)
 */
const CustomIcon = forwardRef<
  SVGSVGElement,
  CustomIconProps & { sz: CustomIconProps['size'] }
>(({ icon, style, sz, className, color }, ref) => {
  const { classes, cx } = useStyles();
  const fontSize = classes[sz!];

  return (
    <Icon
      ref={ref as LegacyRef<SVGSVGElement> & IconRef}
      icon={icon}
      style={{ ...style }}
      className={cx(fontSize, className)}
      color={color}
    />
  );
});
CustomIcon.displayName = 'CustomIcon';

export default CustomIconWrapper;
