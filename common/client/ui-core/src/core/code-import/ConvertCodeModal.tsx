// Converting a notebook, a Python module, a project's zip, an Excel workbook or a CSV
// file alone into a dagboard, in one modal, for a backend that converts
// code (convertsCode). The edition's key form comes first while the assistant isn't ready. The user
// picks the code and the data files it reads, or a workbook, which holds its data, or a CSV file,
// which is its data, or, on a backend that reads repos, gives a public GitHub repo's URL, or a
// folder's, in place of the code, and a prompt, or starts from a file and a prompt they
// gave elsewhere (the overlay's handedOff), under a line saying what the AI vendor gets;
// then sees each operation of the conversion as it ends, with Cancel; then reviews the conversion's
// report, which names the repo and the commit it read. On a backend with bundles, the report is
// above its bundle's preview, as Restore from a backup shows it, with keep or replace: Import saves
// the dagboard and opens it, and closing saves nothing. On a backend without drafts, such as
// studio's, the conversion is already saved in the user's private folder: Keep opens
// it, Discard deletes it with its Logic Bricks, and closing keeps it. A conversion the assistant's
// panel ran, from the single-user prompt's files, opens at that report, and the panel says
// once it's imported or kept. A backend's limits say which types of code it takes (conversion.ts).
// Like the bundles' modal, it reports inline and shows no Iconify icon.
import { useEffect } from 'react';
import { Modal } from '@mantine/core';
import {
  CODE_IMPORT_LIMITS,
  type Bundles,
  type CodeImport,
} from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { useBackend } from '../backend/BackendProvider.tsx';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { useShellSlots } from '../layouts/main-layout/ShellSlots.tsx';
import { BundleReview } from './BundleReview.tsx';
import { isSheet } from './conversion.ts';
import {
  ConversionFailed,
  KeyRefused,
  NoDagboard,
} from './ConversionFailed.tsx';
import { ConversionProgress, OpeningReview } from './ConversionProgress.tsx';
import { PickForm } from './PickForm.tsx';
import { SavedReview } from './SavedReview.tsx';
import { useCodeImportStore } from './useCodeImportStore.ts';
import { useConvertActions } from './useConvertActions.ts';
import { useConvertFlow, type ConvertFlow } from './useConvertFlow.ts';

// For an edition whose assistant needs nothing first
const useAlwaysReady = () => true;

export default function ConvertCodeModal() {
  const { codeImport, bundles } = useBackend();
  const { assistantSetup } = useShellSlots();
  const ready = (assistantSetup?.useReady ?? useAlwaysReady)();
  // Until the assistant is ready, the modal is the edition's setup dialog, then the conversion
  const setup = ready ? undefined : assistantSetup?.dialog;
  const opened = useOverlayStore(
    (state) => state.activeOverlay?.type === 'convertCode'
  );
  // For the main menu's entry, and the sidebar's New's
  useEffect(() => {
    useCodeImportStore.setState({ available: true });
    return () => useCodeImportStore.setState({ available: false });
  }, []);
  const flow = useConvertFlow(bundles);

  if (!codeImport) return null;

  return (
    <Modal
      opened={opened}
      onClose={flow.close}
      title={setup ? setup.title : t('Convert a notebook or code')}
      size="lg"
    >
      {setup ? (
        <setup.Form
          action={t('Continue')}
          dismiss={t('Not now')}
          onDismiss={flow.close}
        />
      ) : (
        <ConvertSteps codeImport={codeImport} bundles={bundles} flow={flow} />
      )}
    </Modal>
  );
}

/** The flow's current step, with what each of its buttons does. */
function ConvertSteps({
  codeImport,
  bundles,
  flow,
}: {
  codeImport: CodeImport;
  bundles?: Bundles;
  flow: ConvertFlow;
}) {
  const { assistantSetup } = useShellSlots();
  const actions = useConvertActions({ codeImport, bundles, flow });
  const { step, picked, close } = flow;
  const sheet = picked.code !== null && isSheet(picked.code.name);

  switch (step.step) {
    case 'pick':
      return (
        <PickForm
          picked={picked}
          setPicked={flow.setPicked}
          note={step.note}
          limits={codeImport.limits ?? CODE_IMPORT_LIMITS}
          saves={codeImport.discard !== undefined}
          repos={codeImport.convertRepo !== undefined}
          onConvert={() => void actions.convert()}
        />
      );

    case 'opening':
      return <OpeningReview />;

    case 'converting':
      return (
        <ConversionProgress
          name={step.name}
          operations={step.operations}
          onCancel={actions.cancel}
        />
      );

    case 'gave-up':
      return (
        <NoDagboard
          answer={step.answer}
          onClose={close}
          onTryAgain={actions.startOver}
        />
      );

    case 'failed':
      return (
        <ConversionFailed
          message={step.message}
          onClose={close}
          onTryAgain={actions.startOver}
          onSetKey={
            step.keyRefused && assistantSetup !== undefined
              ? () => actions.askForKey(step.message)
              : undefined
          }
        />
      );

    case 'key': {
      if (!assistantSetup) return null;
      const { message } = step;
      return (
        <KeyRefused
          message={message}
          Form={assistantSetup.dialog.Form}
          onBack={() => actions.backFromKey(message)}
          onLinked={actions.keyLinked}
        />
      );
    }

    case 'review':
      return (
        <BundleReview
          step={step}
          sheet={sheet}
          conflicts={actions.conflicts}
          onConflicts={actions.setConflicts}
          onStartOver={actions.startOver}
          onImport={() => void actions.runImport()}
        />
      );

    case 'saved':
      return (
        <SavedReview
          step={step}
          sheet={sheet}
          onDiscard={() => void actions.discard()}
          onKeep={actions.keep}
        />
      );
  }
}
