import {
  ActionIcon,
  Button,
  SegmentedControl,
  Switch,
  v8CssVariablesResolver,
  type CSSProperties,
  type CSSVariablesResolver,
  type MantineThemeOverride,
} from '@mantine/core';

// Mantine 9's medium weight, 600, which its labels, titles and menus took over from Mantine 8's 500
// and its buttons and switches kept
const WEIGHT_600 = { '--mantine-font-weight-medium': '600' } as CSSProperties;

// A SegmentedControl's radius, which Mantine 9 takes 4 px off for its items and their indicator
const SEGMENT_RADIUS = { borderRadius: 'var(--sc-radius, var(--mantine-radius-default))' };

/**
 * Mantine 8's look on Mantine 9, which changed it: an `sm` radius (4 px) by default, labels
 * at 500 and buttons at 600, a Switch with no mark in its thumb, and a SegmentedControl's items as
 * round as it. An edition's or the appearance's theme goes over it.
 */
export const MANTINE_8_THEME: MantineThemeOverride = {
  defaultRadius: 'sm',
  fontWeights: { medium: '500' },
  components: {
    ActionIcon: ActionIcon.extend({ styles: { root: WEIGHT_600 } }),
    Button: Button.extend({ styles: { root: WEIGHT_600 } }),
    SegmentedControl: SegmentedControl.extend({ styles: { indicator: SEGMENT_RADIUS, label: SEGMENT_RADIUS } }),
    Switch: Switch.extend({ defaultProps: { withThumbIndicator: false }, styles: { track: WEIGHT_600 } }),
  },
};

/**
 * Mantine 8's CSS variables, with `resolver`'s over them: Mantine 9 made the light variants' colours
 * solid where Mantine 8's were see-through.
 */
export const withMantine8Variables =
  (resolver?: CSSVariablesResolver): CSSVariablesResolver =>
  (theme) => {
    const mantine8 = v8CssVariablesResolver(theme);
    const own = resolver?.(theme);
    return {
      variables: { ...mantine8.variables, ...own?.variables },
      light: { ...mantine8.light, ...own?.light },
      dark: { ...mantine8.dark, ...own?.dark },
    };
  };

/** Mantine 8's CSS variables alone, for a provider with none of its own. */
export const MANTINE_8_VARIABLES = withMantine8Variables();
