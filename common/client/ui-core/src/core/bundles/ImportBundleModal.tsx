// Importing a bundle, in one modal, which Settings' Storage opens as "Restore from a
// backup": the user picks a .zip, sees what importing it would do, as the backend previews
// it, and imports it, keeping or replacing what the workspace already has, the settings and
// appearance a workspace's bundle holds included. The modal reports inline and shows no
// Iconify icon, the dagboards' own included, since Iconify's icons are fetched from its servers.
// A bundle that isn't a backup of the user's workspace is from outside, and isn't restored.
// The steps' state is in restore/useRestoreFlow.ts, what their buttons do in
// restore/useRestoreActions.ts, and each step's view beside them. The parts that show a bundle,
// which the conversion of code and the trust dialog show too, are in modules of their own in this
// folder, and this module exports them as well.
import { Modal } from '@mantine/core';
import type { Bundles } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { useBackend } from '../backend/BackendProvider.tsx';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { BackupPreview } from './restore/BackupPreview.tsx';
import { ImportedReport } from './restore/ImportedReport.tsx';
import { PickBackup, ReadingBackup, RefusedFile } from './restore/PickSteps.tsx';
import { useRestoreActions } from './restore/useRestoreActions.ts';
import { useRestoreFlow, type RestoreFlow } from './restore/useRestoreFlow.ts';

export { hasExisting } from './bundle-preview.ts';
export { BundleContents } from './BundleContents.tsx';
export { ConflictsChoice } from './ConflictsChoice.tsx';
export { Missing } from './Missing.tsx';
export { Section } from './PreviewParts.tsx';
export { WidgetPackages } from './WidgetPackages.tsx';

export function ImportBundleModal() {
  const { bundles } = useBackend();
  const opened = useOverlayStore(
    (state) => state.activeOverlay?.type === 'importBundle'
  );
  const flow = useRestoreFlow();

  if (!bundles) return null;

  return (
    <Modal
      opened={opened}
      onClose={flow.close}
      title={t('Restore from a backup')}
      size="lg"
    >
      <RestoreSteps bundles={bundles} flow={flow} />
    </Modal>
  );
}

/** The step the flow is at, with the actions that move it on. */
function RestoreSteps({
  bundles,
  flow,
}: {
  bundles: Bundles;
  flow: RestoreFlow;
}) {
  const { step } = flow;
  const actions = useRestoreActions(bundles, flow);
  const { pick } = actions;

  switch (step.step) {
    case 'pick':
      return <PickBackup onPick={pick} />;
    case 'reading':
      return <ReadingBackup name={step.name} />;
    case 'refused':
      return (
        <RefusedFile name={step.name} message={step.message} onPick={pick} />
      );
    case 'preview':
      return (
        <BackupPreview
          step={step}
          conflicts={actions.conflicts}
          onConflicts={actions.setConflicts}
          onPick={pick}
          onImport={() => void actions.runImport(step)}
          onAddSource={actions.addSource}
        />
      );
    case 'imported':
      return (
        <ImportedReport
          result={step.result}
          onOpen={actions.open}
          onDone={flow.close}
        />
      );
  }
}
