import type { UseNavigateResult } from '@tanstack/react-router';

type NavigateArgs = Parameters<UseNavigateResult<string>>[0];

/**
 * navigate's options that set the given search params of the page's URL and keep the others, such
 * as a link's `forcedTheme` or `subdag`. ui-core has no route tree of its own, so the router types
 * a search as `never`: this is the one place that says what a search update is.
 */
export function searchChange(
  changes: Record<string, unknown>,
  options: { replace?: boolean } = {}
): NavigateArgs {
  const search = (prev: Record<string, unknown>) => ({ ...prev, ...changes });
  return { ...options, search } as unknown as NavigateArgs;
}
