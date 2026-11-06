import { useEffect, useState } from 'react';
import { loader, type Monaco } from '@monaco-editor/react';

import { useShellSlotsIfAny } from '../../../core/layouts/main-layout/ShellSlots.tsx';

// monaco-editor loads the editor from a CDN by default, and for some reason that is on version 0.43.0
// we need to overwrite this to use the latest version so that we can use the latest features (like the 'linesDecorationsTooltip' option for decorators)
//
// see version 0.43.0:
// https://github.com/microsoft/monaco-editor/blob/v0.43.0/package.json#L4
// this points to the vs code ref of:
// https://github.com/microsoft/vscode/blob/16e9205452dd417e32f164325b589b94892846b4/src/vs/editor/browser/viewParts/linesDecorations/linesDecorations.ts#L106
//
// see version 0.52.0:
// https://github.com/microsoft/monaco-editor/blob/v0.52.0/package.json#L4
// this points to the vs code ref of:
// https://github.com/microsoft/vscode/blob/493330cdc6475247184ea459c66776c3da12cd2d/src/vs/editor/browser/viewParts/linesDecorations/linesDecorations.ts#L106
//
// notice that the newer version has a title prop and this is the logic for the updated 'linesDecorationsTooltip'
const JSDELIVR_MONACO =
  'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.0/min/vs';

let configuring: Promise<void> | undefined;
let configured = false;

/**
 * Configures Monaco's loader for the page, the first time an editor asks: at once with jsDelivr's
 * Monaco, or with the edition's once it has loaded. `loader.config` replaces the instance that the
 * loader holds with the one it's given, so nothing else calls it.
 */
function configureLoader(loadMonaco?: () => Promise<Monaco>): Promise<void> {
  if (configuring) return configuring;
  if (!loadMonaco) {
    loader.config({ paths: { vs: JSDELIVR_MONACO } });
    configured = true;
    return (configuring = Promise.resolve());
  }
  return (configuring = loadMonaco().then(
    (monaco) => {
      loader.config({ monaco });
      configured = true;
    },
    (error: unknown) => {
      // the next editor to open tries again
      configuring = undefined;
      throw error;
    }
  ));
}

/** Where Monaco's loader is: still loading the edition's Monaco, configured, or failed to load it. */
export type MonacoLoad = 'loading' | 'ready' | 'failed';

/**
 * Whether Monaco's loader is configured, with the edition's `loadMonaco` or else with jsDelivr's
 * Monaco, or whether the edition's Monaco failed to load, as when its chunk doesn't download. The
 * editors mount once it's ready, since `@monaco-editor/react` loads Monaco when it mounts. A failed
 * load is tried again when an editor mounts next, though a browser that keeps a failed import for
 * the page, as Chromium does, fails it again until the page reloads.
 */
export function useMonacoLoader(): MonacoLoad {
  const { loadMonaco } = useShellSlotsIfAny();
  // without the slot there's nothing to wait for, so the editors mount on their first render
  const [load, setLoad] = useState<MonacoLoad>(() => {
    if (!loadMonaco) void configureLoader();
    return configured ? 'ready' : 'loading';
  });

  useEffect(() => {
    if (load !== 'loading') return;
    let mounted = true;
    configureLoader(loadMonaco).then(
      () => mounted && setLoad('ready'),
      (error: unknown) => {
        console.error('Monaco initialization: error:', error);
        if (mounted) setLoad('failed');
      }
    );
    return () => {
      mounted = false;
    };
  }, [load, loadMonaco]);

  return load;
}
