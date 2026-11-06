// The preview of a dagboard from outside the app: the bundle the app holds shows the
// dagboard with the results it was exported with, under the banner that says where it came from.
// Once the bundle's sandbox is open, the dagboard runs there as it opens: the page's ports
// are the sandbox's, on a workspace of its own that holds the bundle alone, with a query cache of
// its own, so the bundle's bricks and dagboards never mix with the workspace's, and its bricks run
// on hosts of their own. Its widgets are the built-in ones and the outside widget packages the
// bundle carries, installed in the sandbox alone. Until then, and where the sandbox
// can't open, it runs nothing, and draws the widgets the workspace has: its subdagboards are the
// bundle's own, read from the bundle, with a query cache of its own, and never the workspace's
// dagboards of the same names. Trusting the bundle imports
// it, and Discard forgets it. A reload forgets it too, since nothing of it is saved.
import { t } from '@microquant/model/core/i18n/locale';
import { useMemo, type ReactNode } from 'react';
import { Button, Stack, Text, Title } from '@mantine/core';
import type { DagboardRepository, Sandbox } from '@microquant/api-core';
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';

import { DagboardLayout } from '../../../dashboards/DashboardPage.tsx';
import DagboardProvider from '../../../dashboards/providers/DagboardProvider/DagboardProvider.tsx';
import { ViewOnlyContext } from '../../../dashboards/providers/ViewOnlyContext.ts';
import { InstalledWidgetsProvider } from '../../../dashboards/widgets/installed/installedWidgets.tsx';
import { BackendProvider, useBackend } from '../../backend/BackendProvider.tsx';
import useAppRouter from '../../hooks/useAppRouter.tsx';
import { useInitializedLayoutStore } from '../../hooks/useLayoutStore.ts';
import { useScope } from '../../tenant/TenantProvider.tsx';
import { type OutsideBundle, useUntrustedStore } from './untrusted-store.ts';
import { SandboxBanner, UntrustedPreviewBanner } from './UntrustedBanner.tsx';

export default function UntrustedPreviewPage({
  dashboardId,
}: {
  dashboardId: string;
}) {
  // ** global state ** //
  const bundle = useUntrustedStore((state) => state.bundle);
  const sandbox = useUntrustedStore((state) => state.sandbox);
  const scope = useScope();
  const { push } = useAppRouter();
  const shown = bundle?.untrusted.dagboards.find(
    ({ id }) => id === dashboardId
  );
  const open = sandbox.state === 'open' ? sandbox.sandbox : undefined;

  // ** effects ** //
  useInitializedLayoutStore(
    {
      pageTitle: t('{name} (preview)', { name: dashboardId }),
      spotlightSearchType: 'dashboards',
      dashboardEditMode: undefined,
      dashboardGraphShown: false,
    },
    ['pageTitle', 'dashboardEditMode', 'dashboardGraphShown']
  );

  if (!bundle || !shown) {
    return (
      <Stack align="center" justify="center" h="100%" p="xl" gap="sm">
        <Title order={3}>{t('Nothing to preview')}</Title>
        <Text size="sm" c="dimmed" ta="center" maw={420}>
          {t(
            "A dagboard from outside this app opens here from a link to it, and the preview isn't kept once the app reloads."
          )}
        </Text>
        <Button
          variant="default"
          onClick={() => push(scope.links.home(scope.rootOrg))}
        >
          {t('Your dagboards')}
        </Button>
      </Stack>
    );
  }

  const dagboard = (
    <ViewOnlyContext.Provider value>
      <DagboardProvider
        // A new dagboard of the bundle is another dagboard, and so is one that runs once its sandbox opens
        key={`${bundle.name}/${dashboardId}/${open ? 'sandbox' : 'locked'}`}
        org={scope.rootOrg}
        bucket={scope.privateBucket}
        dashboardId={dashboardId}
        dashboard={shown.dagboard}
        searchMetadata={shown.searchMetadata ?? undefined}
        isRootDagboard
        isSubdagboard={false}
        hiddenNodeIds={[]}
        snapshot={shown.snapshot}
        locked={!open}
      >
        <DagboardLayout
          name={dashboardId}
          viewOnly
          banner={
            open ? (
              <SandboxBanner bundle={bundle} dashboardId={dashboardId} />
            ) : (
              <UntrustedPreviewBanner
                bundle={bundle}
                dashboardId={dashboardId}
                sandbox={sandbox}
              />
            )
          }
        />
      </DagboardProvider>
    </ViewOnlyContext.Provider>
  );

  return open ? (
    <InSandbox sandbox={open}>{dagboard}</InSandbox>
  ) : (
    <FromBundle bundle={bundle}>{dagboard}</FromBundle>
  );
}

/**
 * The tree below it reading dagboards from the bundle alone, as its subdagboards do, with a query
 * cache of its own, while the bundle's sandbox isn't open. It finds the bundle's dagboards where the
 * preview shows them, in the user's own bucket, and writes nothing.
 */
function FromBundle({
  bundle,
  children,
}: {
  bundle: OutsideBundle;
  children: ReactNode;
}) {
  const backend = useBackend();
  const queryClient = useQueryClient();
  const scope = useScope();
  const { rootOrg, privateBucket } = scope;
  const ports = useMemo(() => {
    const own = (org: string, bucket: string) =>
      org === rootOrg && bucket === privateBucket;
    const refused = () =>
      Promise.reject(
        new Error(t('A dagboard from outside saves nothing until you trust it'))
      );
    const dagboardRepository: DagboardRepository = {
      get: async ({ org, bucket, id }) => {
        const found = own(org, bucket)
          ? bundle.untrusted.dagboards.find((d) => d.id === id)
          : undefined;
        return found
          ? {
              dagboard: found.dagboard,
              searchMetadata: found.searchMetadata ?? undefined,
            }
          : { dagboard: null };
      },
      put: refused,
      delete: refused,
      listSummaries: async () => [],
    };
    return { ...backend, dagboardRepository };
  }, [backend, bundle, rootOrg, privateBucket]);
  // One per bundle
  const cache = useMemo(
    () => new QueryClient({ defaultOptions: queryClient.getDefaultOptions() }),
    [queryClient, bundle]
  );
  return (
    <BackendProvider backend={ports}>
      <QueryClientProvider client={cache}>{children}</QueryClientProvider>
    </BackendProvider>
  );
}

/**
 * The tree below it on the sandbox's ports, with a query cache of its own, for as long as the
 * sandbox is open, and, for a sandbox that installs widget packages, the widgets of its own.
 */
function InSandbox({
  sandbox,
  children,
}: {
  sandbox: Sandbox;
  children: ReactNode;
}) {
  const backend = useBackend();
  const queryClient = useQueryClient();
  const {
    dagCompute,
    functionCatalog,
    dagboardRepository,
    snapshots,
    widgets,
  } = sandbox;
  const ports = useMemo(
    () => ({
      ...backend,
      dagCompute,
      functionCatalog,
      dagboardRepository,
      snapshots,
      widgets,
    }),
    [
      backend,
      dagCompute,
      functionCatalog,
      dagboardRepository,
      snapshots,
      widgets,
    ]
  );
  // One per sandbox
  const cache = useMemo(
    () => new QueryClient({ defaultOptions: queryClient.getDefaultOptions() }),
    [queryClient, sandbox]
  );
  return (
    <BackendProvider backend={ports}>
      <QueryClientProvider client={cache}>
        {widgets ? (
          <InstalledWidgetsProvider>{children}</InstalledWidgetsProvider>
        ) : (
          children
        )}
      </QueryClientProvider>
    </BackendProvider>
  );
}
