// The shell's providers, which each edition's own nest as the single-user app's did
// and as studio's RootProviders did: the query client, the backend, the edition's tenant,
// its slots and its appearance, the theme, and the widget registry, around the router. The edition
// gives what is its own, and the shell decides the rest: the theme is the app's look's (theme.ts), under the appearance's settings, and the charts show no logos of their libraries, since
// the Licences page credits them. The pages read again what changes under them, as
// a folder's sync brings a brick in.
import type { ComponentType, ReactNode } from 'react';
import type { Backend } from '@microquant/api-core';
import type { DefaultAppearance } from '@microquant/ui-core/core/appearance/Appearance.types.ts';
import { AppearanceProvider } from '@microquant/ui-core/core/appearance/AppearanceProvider.tsx';
import { BackendProvider } from '@microquant/ui-core/core/backend/BackendProvider.tsx';
import type { ForcedTheme } from '@microquant/ui-core/core/hooks/useForcedTheme.ts';
import { ShellSlotsProvider, type ShellSlots } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import ThemeProvider from '@microquant/ui-core/core/providers/ThemeProvider.tsx';
import { StorageChanges } from '@microquant/ui-core/core/workspace-storage/storage-changes.ts';
import { queryClient } from '@microquant/ui-core/core/utils/queryClient.tsx';
import { InstalledWidgetsProvider } from '@microquant/ui-core/dashboards/widgets/installed/installedWidgets.tsx';
import { ChartCreditsProvider } from '@microquant/widgets/shared/chart-credits.ts';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, type AnyRouter } from '@tanstack/react-router';
import { APP_THEME } from './theme.ts';

/** A provider of the edition's, around the shell's below it. */
type EditionProvider = ComponentType<{ children: ReactNode }>;

/** The query client's provider: a plain one, which keeps no query in the browser. */
function PlainQueries({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

interface AppShellProvidersProps {
  backend: Backend;
  router: AnyRouter;
  /** The edition's tenant, which gives the pages its scope, such as ui-core's `TenantProvider`. */
  Tenant: EditionProvider;
  slots: ShellSlots;
  /** The edition's appearance, for when nothing is stored. */
  appearance: DefaultAppearance;
  /** Default: a plain provider of ui-core's query client, which keeps no query in the browser. */
  Queries?: EditionProvider;
  /** The widget registry. Default: the built-in widgets, and those installed in the workspace beside them. */
  Widgets?: EditionProvider;
  /** A theme over the user's, such as an AI client's. */
  forcedTheme?: ForcedTheme;
  /** Shown beside the routes, inside the providers. */
  children?: ReactNode;
}

export function AppShellProviders({
  backend, router, Tenant, slots, appearance, Queries = PlainQueries, Widgets = InstalledWidgetsProvider, forcedTheme, children,
}: AppShellProvidersProps) {
  return (
    <Queries>
      <BackendProvider backend={backend}>
        <StorageChanges />
        <Tenant>
          <ShellSlotsProvider slots={slots}>
            <AppearanceProvider defaults={appearance}>
              <ThemeProvider router={router} theme={APP_THEME} forcedTheme={forcedTheme}>
                <ChartCreditsProvider value="page">
                  <Widgets>
                    <RouterProvider router={router} />
                  </Widgets>
                  {children}
                </ChartCreditsProvider>
              </ThemeProvider>
            </AppearanceProvider>
          </ShellSlotsProvider>
        </Tenant>
      </BackendProvider>
    </Queries>
  );
}
