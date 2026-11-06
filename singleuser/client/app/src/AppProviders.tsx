// The app's providers: the shell's (app-shell's AppShellProviders), with the app's tenant, its
// one org, its slots and its appearance. The query client is the shell's one, which keeps no
// query in the browser, since the monoserver holds the data, and runs whatever the browser's
// online state (query-client.ts), and the widget registry has the
// outside widget packages installed in the workspace beside the built-in widgets.
// In an AI client's frame, the app has its own slots, takes the client's theme, and adds its call
// panel beside the routes.
import type { ReactNode } from 'react';
import type { Backend } from '@microquant/api-core';
import { AppShellProviders } from '@microquant/app-shell/AppShellProviders.tsx';
import type { ForcedTheme } from '@microquant/ui-core/core/hooks/useForcedTheme.ts';
import type { ShellSlots } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { TenantProvider } from '@microquant/ui-core/core/tenant/TenantProvider.tsx';
import { APP_APPEARANCE } from './appearance.ts';
import type { AppRouter } from './router.tsx';
import { APP_SCOPE } from './scope.ts';
import { APP_SHELL_SLOTS } from './shell-slots.ts';

interface AppProvidersProps {
  backend: Backend;
  router: AppRouter;
  /** Default: the app's, APP_SHELL_SLOTS. */
  slots?: ShellSlots;
  /** A theme over the user's, such as the AI client's. */
  forcedTheme?: ForcedTheme;
  /** Shown beside the routes, inside the providers. */
  children?: ReactNode;
}

/** The app's tenant: its one org, APP_SCOPE. */
function AppTenant({ children }: { children: ReactNode }) {
  return <TenantProvider scope={APP_SCOPE}>{children}</TenantProvider>;
}

export function AppProviders({ backend, router, slots = APP_SHELL_SLOTS, forcedTheme, children }: AppProvidersProps) {
  return (
    <AppShellProviders backend={backend} router={router} Tenant={AppTenant} slots={slots} appearance={APP_APPEARANCE} forcedTheme={forcedTheme}>
      {children}
    </AppShellProviders>
  );
}
