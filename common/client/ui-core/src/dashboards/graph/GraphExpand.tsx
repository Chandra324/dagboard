import { t } from '@microquant/model/core/i18n/locale';
import { useEffect } from 'react';
import { ActionIcon, Loader, Tooltip } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import { OVER_THE_PAGE } from '../toolbar/useFullView.ts';
import { switchSoon, useViewSwitch } from '../toolbar/view-switch.ts';
import { useGraphExpanded } from './useDagboardView.ts';

/**
 * The split's control, in the graph's top right corner: a toggle that expands the graph,
 * which then fills the page's area while the dagboard is out of sight, still mounted, and goes
 * back to the split, the graph above the dagboard. Its press paints first, as the toolbar's Edit
 * and Graph do. The toolbar's Full screen is another thing.
 */
export function GraphExpandButton() {
  // ** global state ** //
  const expanded = useGraphExpanded();
  const editing =
    useLayoutStore((state) => state.dashboardEditMode) !== undefined;
  const setDashboardSplit = useLayoutStore((state) => state.setDashboardSplit);
  const pending = useViewSwitch((s) => s.pending);

  // ** local vars ** //
  const busy = pending?.button === 'expand';
  const shownExpanded = busy ? pending.view === 'graph' : expanded;

  // ** handlers ** //
  const press = () =>
    switchSoon(
      {
        button: 'expand',
        editing,
        graphOn: true,
        view: expanded ? 'split' : 'graph',
      },
      () => setDashboardSplit(expanded)
    );

  return (
    <Tooltip
      label={shownExpanded ? t('Back to the split') : t('Expand the graph')}
      withinPortal
      position="left"
    >
      <ActionIcon
        variant="default"
        aria-label={t('Expand the graph')}
        aria-pressed={shownExpanded}
        aria-busy={busy || undefined}
        onClick={press}
        data-tour="dagboard-graph-expand"
      >
        {busy ? (
          <Loader size="1rem" color="currentColor" />
        ) : (
          <CustomIcon
            icon={
              shownExpanded
                ? 'tabler:arrows-minimize'
                : 'tabler:arrows-maximize'
            }
          />
        )}
      </ActionIcon>
    </Tooltip>
  );
}

/**
 * Escape in the expanded graph returns to the split, once nothing's open over the page, and
 * before it leaves the full view: its listener is the document's, which comes before the window's.
 */
export function useEscapeToSplit() {
  // ** global state ** //
  const expanded = useGraphExpanded();
  const setDashboardSplit = useLayoutStore((state) => state.setDashboardSplit);

  // ** effects ** //
  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        document.querySelector(OVER_THE_PAGE) === null
      ) {
        event.preventDefault();
        setDashboardSplit(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expanded, setDashboardSplit]);
}
