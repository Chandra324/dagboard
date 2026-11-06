// The spotlight's categories, and the page's own, apart from the spotlight itself, so the header's
// search, which every page has, doesn't bring the lazy spotlight into the first load.
import { useLocation } from '@tanstack/react-router';
import useAllFunctions from '../../../dashboards/hooks/useAllFunctions.ts';
import {
  brickKindOf,
  functionNameToInfo,
  newFunctionPage,
  type FunctionInfo,
} from '../../../functions/utils/fn-utils.ts';
import type { Scope } from '../../tenant/scope.ts';
import { useScope } from '../../tenant/TenantProvider.tsx';

/** The categories: the dagboards, the Logic Bricks, and the Link Bricks on their own. */
export const SPOTLIGHT_CATEGORIES = ['dashboards', 'functions', 'links'] as const;
export type SpotlightSearchType = (typeof SPOTLIGHT_CATEGORIES)[number];

/**
 * The spotlight category of the page at `pathname`, from its first segment after any org segment:
 * Link Bricks for a brick's page that's in `linkPages`, the pages of the Link Bricks, as
 * `useLinkBrickPages` gives them.
 */
export const getSpotlightContext = (
  pathname: string,
  scope: Scope,
  linkPages: readonly string[] = []
): SpotlightSearchType => {
  const page = scope.links.pagePath(pathname);
  const pathSegment = page.split('/')[1] || 'dashboards';
  if (pathSegment === 'functions' && linkPages.includes(page)) {
    return 'links';
  }

  return (
    (SPOTLIGHT_CATEGORIES.indexOf(pathSegment as SpotlightSearchType) !== -1 &&
      (pathSegment as SpotlightSearchType)) ||
    'dashboards'
  );
};

/**
 * The pages of the Link Bricks there are, as the scope's `pagePath` names them, for
 * `getSpotlightContext`, and a new brick's while its URL starts it as a Link Brick, which has no
 * metadata until it's saved.
 */
export function useLinkBrickPages(): string[] {
  const scope = useScope();
  const { data: functionsMetadata } = useAllFunctions();
  const newLink = useLocation({
    select: (location) =>
      (location.search as { kind?: unknown }).kind === 'link',
  });
  const pageOf = (info: FunctionInfo) =>
    scope.links.pagePath(scope.links.function(info));
  const pages = Object.entries(functionsMetadata?.items || {})
    .filter(([, fn]) => brickKindOf(fn) === 'link')
    .map(([fnModule]) => pageOf(functionNameToInfo(fnModule, scope)));
  return newLink ? [...pages, pageOf(newFunctionPage(scope))] : pages;
}
