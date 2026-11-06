// The dagboards' list at /dashboards, as studio's page shows it, with Convert a notebook or code
// above it; the workspace's backup and restore are in Settings' Your data. The home shows the
// app's own list. The tab says Dagboards.
import { ScrollArea } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';
import { usePageTitle } from '@microquant/ui-core/core/overlays/DocumentTitleSyncronizer.tsx';
import DashboardsPage from '@microquant/ui-core/dashboards/dashboards-page/DashboardsPage.tsx';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';

export default function DagboardsRoute() {
  // The tab says Dagboards, in the chosen language
  useLocaleChoice();
  usePageTitle(t('Dagboards'));
  return (
    <ScrollArea
      h="100%"
      w="100%"
      pos="relative"
      scrollbars="y"
      // The scrollbar stays above the list's sticky controls
      styles={{ thumb: { zIndex: 3 } }}
    >
      <DashboardsPage />
    </ScrollArea>
  );
}
