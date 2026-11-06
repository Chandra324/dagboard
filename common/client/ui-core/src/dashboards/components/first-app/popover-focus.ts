/** The popover's buttons that can take the focus, in the page's order */
export const buttonsOf = (popover: HTMLElement | null): HTMLElement[] => [
  ...(popover?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []),
];

/**
 * The button that Tab, or Shift+Tab when `backwards`, goes to from the one `at`, of `count`, going
 * round: from none, at -1, Tab goes to the first and Shift+Tab to the last.
 */
export function tabTarget(at: number, count: number, backwards: boolean): number {
  if (backwards) return at <= 0 ? count - 1 : at - 1;
  return (at + 1) % count;
}
