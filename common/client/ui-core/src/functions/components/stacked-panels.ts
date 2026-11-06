/**
 * The resize handle between the brick page's panels `first` and `second`: side by side, or, where
 * the page is `stacked`, as on a phone, one above the other.
 */
export const between = (stacked: boolean, first: string, second: string) =>
  stacked
    ? ({
        orientation: 'horizontal',
        adjacentPanelIds: { top: first, bottom: second },
      } as const)
    : ({
        orientation: 'vertical',
        adjacentPanelIds: { left: first, right: second },
      } as const);
