// The outside widget packages installed, from the backend's Widgets port, in the widget
// registry beside the built-in widgets: each installed package that passes its check is drawn in
// its sandboxed frame (framedWidget), and marked with its package. The Settings dialog's Widgets
// section installs them by name from a source the user added, never from a file, removes
// them, and keeps the sources they may come from and the publishers they may come from.
import { t } from '@microquant/model/core/i18n/locale';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AllowedPublisher,
  AllowedPublishers,
  CheckedPackage,
  InstalledWidget,
  ListedPackageSource,
  PackageSources,
  Widgets,
} from '@microquant/api-core';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { useBackend } from '../../../core/backend/BackendProvider.tsx';
import { framedWidget } from '../frame/framedWidget.tsx';
import { UnavailableWidgetsProvider } from '../UnknownWidget.tsx';
import {
  createLiveWidgetRegistry,
  defaultWidgets,
  WidgetRegistryProvider,
  WidgetRegistryVersionProvider,
  type AppWidget,
} from '../widgetRegistry.ts';

const INSTALLED_WIDGETS = ['installed-widgets'];

/** The installed packages, by name, as the backend lists them: kept until one is installed or removed. */
export const installedWidgetsQueryOptions = (widgets: Widgets | undefined) =>
  queryOptions({
    queryKey: INSTALLED_WIDGETS,
    queryFn: (): Promise<InstalledWidget[]> => widgets!.list(),
    enabled: widgets !== undefined,
    staleTime: Infinity,
    // The app waits for the list, so a failure gives the built-in widgets at once, not after retries
    retry: false,
  });

/** The installed packages, for a backend that installs them. */
export function useInstalledWidgets() {
  const { widgets } = useBackend();
  return useQuery(installedWidgetsQueryOptions(widgets));
}

/**
 * Lists the packages again, once the assistant made or changed the workspace's own widget,
 * so the registry has it. Resolves once they're listed.
 */
export function useRefreshInstalledWidgets(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: INSTALLED_WIDGETS }),
    [queryClient]
  );
}

/** Removes an installed package, by its name, and lists the packages again. */
export function useRemoveWidget() {
  const { widgets } = useBackend();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => widgets!.remove(name),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: INSTALLED_WIDGETS }),
  });
}

const PACKAGE_SOURCES = ['package-sources'];

/** The sources packages may come from, for a backend where the user chooses them. */
const packageSourcesQueryOptions = (
  sources: PackageSources | undefined
) =>
  queryOptions({
    queryKey: PACKAGE_SOURCES,
    queryFn: (): Promise<ListedPackageSource[]> => sources!.list(),
    enabled: sources !== undefined,
    staleTime: Infinity,
  });

/** The sources packages may come from, for a backend where the user chooses them. */
export function usePackageSources() {
  const { widgets } = useBackend();
  return useQuery(packageSourcesQueryOptions(widgets?.sources));
}

/**
 * Adds the npm registry at `url`, npm's public one for now, and lists the sources again, for a
 * backend where the user adds them.
 */
export function useAddPackageSource() {
  const { widgets } = useBackend();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (url: string) => widgets!.sources!.add!('npm', url),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: PACKAGE_SOURCES }),
  });
}

/**
 * Downloads a package by its name, at an exact version or its latest, from the source at `url`,
 * installs it, only as the file of `sha256` when given, and lists the packages again.
 */
export function useInstallFromSource() {
  const { widgets } = useBackend();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      url,
      name,
      version,
      sha256,
    }: {
      url: string;
      name: string;
      version?: string;
      sha256?: string;
    }): Promise<InstalledWidget> =>
      widgets!.sources!.install(url, name, version, sha256),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: INSTALLED_WIDGETS }),
  });
}

/**
 * Downloads a package by its name, at an exact version or its latest, from the source at `url`,
 * and checks it as an install does, without installing it, for a backend whose sources check one.
 * 
 */
export function useCheckFromSource() {
  const { widgets } = useBackend();
  return useMutation({
    mutationFn: ({
      url,
      name,
      version,
    }: {
      url: string;
      name: string;
      version?: string;
    }): Promise<CheckedPackage> =>
      widgets!.sources!.check!(url, name, version),
  });
}

/** Removes a source, by its URL, and lists the sources again, for a backend where the user removes them. */
export function useRemovePackageSource() {
  const { widgets } = useBackend();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (url: string) => widgets!.sources!.remove!(url),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: PACKAGE_SOURCES }),
  });
}

const ALLOWED_PUBLISHERS = ['allowed-publishers'];

/** The publishers packages may come from, for a backend where the user chooses them. */
const allowedPublishersQueryOptions = (
  publishers: AllowedPublishers | undefined
) =>
  queryOptions({
    queryKey: ALLOWED_PUBLISHERS,
    queryFn: (): Promise<AllowedPublisher[]> => publishers!.list(),
    enabled: publishers !== undefined,
    staleTime: Infinity,
  });

/** The publishers packages may come from, for a backend where the user chooses them. */
export function useAllowedPublishers() {
  const { widgets } = useBackend();
  return useQuery(allowedPublishersQueryOptions(widgets?.publishers));
}

/**
 * Allows packages from an npm scope or an npm user's name, and lists the publishers again, for a
 * backend where the user allows them.
 */
export function useAllowPublisher() {
  const { widgets } = useBackend();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (publisher: string) =>
      widgets!.publishers!.add!('npm', publisher),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ALLOWED_PUBLISHERS }),
  });
}

/**
 * No longer allows packages from a publisher, keeping those installed, and lists the publishers
 * again, for a backend where the user removes them.
 */
export function useRemoveAllowedPublisher() {
  const { widgets } = useBackend();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (publisher: string) =>
      widgets!.publishers!.remove!('npm', publisher),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ALLOWED_PUBLISHERS }),
  });
}

/** An installed package the registry leaves out, and why. */
interface LeftOutWidget {
  name: string;
  reason: string;
  /** Its widget's type, where it's known without its package: the type `typeOf` gives it. */
  type?: string;
}

/**
 * The registry's widgets: the built-in ones, and each installed package that passed its check,
 * framed, with its package as its source. A package whose widget's type a built-in widget or an
 * earlier package has is left out, as is one that can't be framed, and the built-in widget keeps
 * its type: the backend refuses such a package, but a later release of the app may add a built-in
 * widget of that type. Only a package that `replaces` gives, such as one of the multi-user
 * edition's own extensions, takes a built-in widget's type, in its place. A package that
 * `typeOf` gives a type, such as a third-party extension's, keyed by its reference, has
 * that type in the registry, in place of its manifest's, so it collides with no other widget.
 */
export function installedAppWidgets(
  installed: readonly InstalledWidget[],
  builtIn: readonly AppWidget[] = defaultWidgets,
  replaces: (widget: InstalledWidget) => boolean = () => false,
  typeOf: (widget: InstalledWidget) => string | undefined = () => undefined
): { widgets: AppWidget[]; leftOut: LeftOutWidget[] } {
  const widgets = [...builtIn];
  const leftOut: LeftOutWidget[] = [];
  const builtInTypes = new Set(builtIn.map(({ config }) => config.subType));
  const types = new Set<string>();
  for (const { record, pkg, problem } of installed) {
    const keyed = typeOf({ record, pkg, problem });
    if (pkg === undefined) {
      leftOut.push({
        name: record.name,
        reason: problem ?? t("its package can't be read"),
        ...(keyed !== undefined && { type: keyed }),
      });
      continue;
    }
    const subType = keyed ?? pkg.manifest.widget.subType;
    const replacing =
      builtInTypes.has(subType) && replaces({ record, pkg, problem });
    if (types.has(subType) || (builtInTypes.has(subType) && !replacing)) {
      leftOut.push({
        name: record.name,
        reason: t('another widget has its type, {type}', { type: subType }),
      });
      continue;
    }
    try {
      const frame = framedWidget(pkg);
      const framed: AppWidget = {
        ...frame,
        ...(keyed !== undefined && {
          config: { ...frame.config, subType: keyed },
        }),
        source: {
          name: record.name,
          version: record.version,
          ...(record.own === true && { own: true }),
        },
      };
      if (replacing) {
        widgets.splice(
          widgets.findIndex(({ config }) => config.subType === subType),
          1,
          framed
        );
      } else {
        widgets.push(framed);
      }
      types.add(subType);
    } catch (err) {
      leftOut.push({
        name: record.name,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return { widgets, leftOut };
}

/**
 * Gives its children the registry of the built-in widgets and the installed ones, for a backend
 * that installs packages. It draws its children once the packages are listed, so a dagboard opened
 * at once finds them, or with the built-in widgets alone when listing them fails. Installing or
 * removing one changes the registry's widgets but not the registry, so a dagboard open in edit
 * mode keeps what it has. `builtIn` are the edition's built-in widgets: the default ones, unless
 * it draws some of their types with other implementations, as studio may with Highcharts.
 * `replaces` gives the installed packages that take a built-in widget's type in its place, as
 * studio's own extensions do: none by default. `typeOf` gives the type of those keyed by
 * another than their manifest's, as studio's third-party extensions are. A dagboard's
 * placeholder for a package left out with its type says why it isn't drawn.
 */
export function InstalledWidgetsProvider({
  children,
  builtIn = defaultWidgets,
  replaces,
  typeOf,
}: {
  children: ReactNode;
  builtIn?: readonly AppWidget[];
  replaces?: (widget: InstalledWidget) => boolean;
  typeOf?: (widget: InstalledWidget) => string | undefined;
}) {
  const { widgets: port } = useBackend();
  const { data, isPending, error } = useInstalledWidgets();
  const { widgets, leftOut } = useMemo(
    () => installedAppWidgets(data ?? [], builtIn, replaces, typeOf),
    [data, builtIn, replaces, typeOf]
  );
  const unavailable = useMemo(
    () =>
      new Map(
        leftOut.flatMap(({ type, reason }) =>
          type === undefined ? [] : [[type, reason] as const]
        )
      ),
    [leftOut]
  );
  const [live] = useState(() => createLiveWidgetRegistry(widgets));
  live.set(widgets);
  useEffect(() => {
    for (const { name, reason } of leftOut) {
      console.warn(`The widget package ${name} isn't drawn: ${reason}`);
    }
  }, [leftOut]);
  useEffect(() => {
    if (error) console.error('Error listing the installed widgets', error);
  }, [error]);
  if (port !== undefined && isPending) {
    return null;
  }
  return (
    <WidgetRegistryProvider value={live.registry}>
      <WidgetRegistryVersionProvider value={live.version}>
        <UnavailableWidgetsProvider value={unavailable}>
          {children}
        </UnavailableWidgetsProvider>
      </WidgetRegistryVersionProvider>
    </WidgetRegistryProvider>
  );
}
