import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  fromAppearance,
  toAppearance,
} from '@microquant/model/core/utils/converters/appearance-converter';
import { useIsRestoring } from '@tanstack/react-query';
import {
  ChartThemeProvider,
  type ChartTheme,
} from '@microquant/widgets/shared/chart-theme.ts';
import { useStoreWithEqualityFn } from 'zustand/traditional';

import {
  GeneralLogger,
  RendererLogger,
} from '../logging/utils/logger.ts';
import {
  createMutationStore,
  type MutationStoreState,
} from '../utils/createMutationStore.ts';
import { hotModuleReplacementWrapper } from '../utils/hotModuleReplacementWrapper.ts';
import {
  localStorageGetItem,
  localStorageSetItem,
} from '../utils/localStorageAccess.ts';
import { rpcCodeFromResponse } from '../utils/rpc-utils.ts';
import { useBackend } from '../backend/BackendProvider.tsx';
import { useScope } from '../tenant/TenantProvider.tsx';
import { useUserSettings } from '../user-settings/index.ts';
import type { DefaultAppearance } from './Appearance.types.ts';
import { defaultValuesOf } from './default-values.ts';
import { appearanceToParsedSection } from './hooks/converter/appearanceToParsedSection.ts';
import { migrateAppearance } from './migrate-appearance.ts';

// Where the browser keeps the last appearance loaded. The key predates the name Appearance, and is
// kept so that the appearance already kept still shows while the stored one loads.
const LOCAL_STORAGE_KEY = 'org-settings';

/**
 * Provides the appearance to the tree below it: what is stored for the org, else the edition's
 * `defaults`, as a store that the editor can change, save and delete, and read again when
 * something else, such as a bundle's import, writes it (useReloadAppearance).
 */
export function AppearanceProvider({
  defaults,
  children,
}: {
  defaults: DefaultAppearance;
  children: ReactNode;
}) {
  // this is used to prevent the app from rendering while the query is restoring (populating the state from the cache)
  const isRestoring = useIsRestoring();

  if (isRestoring) {
    return null;
  }

  return (
    <AppearanceStoreProvider defaults={defaults}>
      {children}
    </AppearanceStoreProvider>
  );
}

type AppearanceStore = ReturnType<
  typeof createMutationStore<Record<string, unknown>>
>;
export const AppearanceContext = hotModuleReplacementWrapper(
  '__APPEARANCE_CONTEXT__',
  createContext<{
    store: AppearanceStore;
    defaults: DefaultAppearance;
    /** Reads the stored appearance again. */
    reload: () => void;
  } | null>(null)
);

/**
 * This is a typical zustand provider utilized to initialize the store and provide it to the app.
 *
 * see: https://zustand.docs.pmnd.rs/guides/initialize-state-with-props#store-creator-with-createstore
 */
function AppearanceStoreProvider({
  defaults,
  children,
}: {
  defaults: DefaultAppearance;
  children: ReactNode;
}) {
  RendererLogger().info('AppearanceProvider');
  // global state
  const { isFetched: isUserSettingsFetched, refetch: refetchUserSettings } =
    useUserSettings();
  const scope = useScope();
  // The appearance of the scope's `appearance` org, else of its org
  const org = scope.appearance ?? scope.org;
  const { settingsRepository } = useBackend();
  const defaultValues = useMemo(
    () => defaultValuesOf(defaults.fields),
    [defaults]
  );

  // local state
  const [appearanceStore, setAppearanceStore] = useState<AppearanceStore>();
  // Reads the stored appearance into the store, once the effect has made it
  const load = useRef<() => void>(undefined);
  const reload = useCallback(() => load.current?.(), []);
  const context = useMemo(
    () => appearanceStore && { store: appearanceStore, defaults, reload },
    [appearanceStore, defaults, reload]
  );

  // effects
  useEffect(() => {
    let appearanceStore: AppearanceStore;
    const createOrUpdateAppearanceStore = (
      stored: Record<string, unknown>
    ) => {
      // As the edition's settings name them now, so the editor and the readers find them
      const appearance = migrateAppearance(stored);
      if (appearanceStore === undefined) {
        appearanceStore = createMutationStore(
          appearance,
          (appearance) => {
            GeneralLogger().info('Saving the appearance');
            return settingsRepository
              .saveAppearance(org, toAppearance(appearance))
              .then(() => {
                GeneralLogger().info(
                  'Appearance saved, updating local storage and global state'
                );
                localStorageSetItem(LOCAL_STORAGE_KEY, appearance);
                return appearance;
              });
          },
          () => {
            GeneralLogger().info('Deleting the appearance');
            return settingsRepository.deleteAppearance(org).then(() => {
              GeneralLogger().info(
                'Appearance deleted, updating local storage and global state'
              );
              localStorageSetItem(LOCAL_STORAGE_KEY, null);
              return defaultValues;
            });
          }
        );
        setAppearanceStore(appearanceStore!);
      } else {
        appearanceStore.setState(() => {
          // re-initialize
          return {
            state: appearance,
            isDirty: false,
            _initialState: appearance,
          };
        });
      }
    };
    const appearance = localStorageGetItem<Record<string, unknown> | null>(
      LOCAL_STORAGE_KEY
    );
    if (appearance !== null) {
      GeneralLogger().info('Retrieved the appearance from local storage');
      createOrUpdateAppearanceStore(appearance.value || defaultValues);
    }
    // refetch regardless of the local storage value, to make sure we have the latest value
    const fetchAppearance = () => {
      GeneralLogger().info('Refetching the appearance from the backend');
      settingsRepository
        .getAppearance(org)
        .then((appearance) => {
          return fromAppearance(appearance);
        })
        .then((appearance) => {
          GeneralLogger().info(
            'Appearance found, updating local storage and global state'
          );
          localStorageSetItem(LOCAL_STORAGE_KEY, appearance);
          createOrUpdateAppearanceStore(appearance);
        })
        .catch(async (reason) => {
          const [rpcCode] = await rpcCodeFromResponse(reason);
          if (rpcCode === 'NOT_FOUND') {
            GeneralLogger().info(
              'No appearance found, updating local storage and global state'
            );
            localStorageSetItem(LOCAL_STORAGE_KEY, null);
            createOrUpdateAppearanceStore(defaultValues);
          } else if (appearanceStore === undefined) {
            GeneralLogger().info(
              'Loading the appearance failed and no local storage value found, updating global state'
            );
            createOrUpdateAppearanceStore(defaultValues);
          }
        });
    };
    fetchAppearance();
    load.current = fetchAppearance;
  }, [org, settingsRepository, defaultValues]);

  useEffect(() => {
    refetchUserSettings();
  }, [refetchUserSettings]);

  if (context === undefined || !isUserSettingsFetched) {
    return null;
  }

  return (
    <AppearanceContext.Provider value={context}>
      <AppearanceChartTheme>{children}</AppearanceChartTheme>
    </AppearanceContext.Provider>
  );
}

// The color axis's settings, which only the charts that color by value take
const WITHOUT_COLOR_AXIS = {
  'dashboard-theme.colorAxis.stops': false,
  'dashboard-theme.colorAxis.minColor': false,
  'dashboard-theme.colorAxis.maxColor': false,
};

/** Gives the widgets the charts' theme: the appearance's dashboard-theme section. */
function AppearanceChartTheme({ children }: { children: ReactNode }) {
  const values = useAppearanceStore((s) => s.state);
  const { fields } = useDefaultAppearance();
  const theme = useMemo(
    () =>
      ({
        withColorAxis: appearanceToParsedSection(
          fields,
          values,
          'dashboard-theme'
        ),
        withoutColorAxis: appearanceToParsedSection(
          fields,
          values,
          'dashboard-theme',
          WITHOUT_COLOR_AXIS
        ),
      }) as ChartTheme,
    [fields, values]
  );
  return <ChartThemeProvider value={theme}>{children}</ChartThemeProvider>;
}

function useAppearanceContext() {
  const context = useContext(AppearanceContext);
  if (!context)
    throw new Error('Missing AppearanceContext.Provider in the tree');
  return context;
}

/** Selects from the appearance store: the setting values by name, and the editor's actions. */
export function useAppearanceStore<T>(
  selector: (state: MutationStoreState<Record<string, unknown>>) => T,
  equalityFn?: (left: T, right: T) => boolean
): T {
  const { store } = useAppearanceContext();
  return useStoreWithEqualityFn(store, selector, equalityFn);
}

/**
 * Reads the stored appearance again, as after an import wrote it, so the new look shows without a
 * reload of the page. Does nothing outside an AppearanceProvider.
 */
export function useReloadAppearance(): () => void {
  const context = useContext(AppearanceContext);
  return context?.reload ?? noReload;
}

const noReload = () => {};

/** The appearance the edition supplied, for when nothing is stored. */
export function useDefaultAppearance(): DefaultAppearance {
  return useAppearanceContext().defaults;
}

/**
 * The edition's name, from the appearance it supplied, or undefined outside an AppearanceProvider, as
 * where a page is rendered on its own.
 */
export function useEditionName(): string | undefined {
  return useContext(AppearanceContext)?.defaults.branding.name;
}
