// Use: a source's dagboard copied into the workspace, as Open does a sample, from its
// read-only banner or Settings' Sources. Its git source's bricks stay pinned references, so the
// workspace keeps the source's commit as the library's version, and a copy out of a source whose
// code came from outside the app is the user trusting it, once the dry run showed what it carries.
import { BROWSER_NAMESPACE } from '@microquant/contracts/sources';

import useOverlayStore from '../hooks/useOverlayStore.ts';
import { useScope } from '../tenant/TenantProvider.tsx';
import { openSettings } from '../user-settings/openSettings.ts';
import { SaveCopyDialog } from './ReadOnlySourceBanner.tsx';
import { useWorkspaceSources } from './workspace-sources.ts';

export function UseDagboardDialog() {
  const overlay = useOverlayStore((state) =>
    state.activeOverlay?.type === 'useSourceDagboard'
      ? state.activeOverlay
      : undefined
  );
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const { org } = useScope();
  const { data: listed } = useWorkspaceSources();
  const source = listed?.sources.find(
    ({ namespace }) => namespace === overlay?.namespace
  );
  if (overlay === undefined || source === undefined) return null;
  const close = () => setActiveOverlay(null);
  const { back } = overlay;
  return (
    <SaveCopyDialog
      key={`${overlay.namespace}/${overlay.id}`}
      source={source}
      org={org}
      id={overlay.id}
      to={BROWSER_NAMESPACE}
      onClose={close}
      onCancel={back === undefined ? close : () => openSettings(back)}
    />
  );
}
