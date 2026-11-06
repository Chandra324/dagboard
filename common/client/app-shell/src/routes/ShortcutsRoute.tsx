// Keyboard shortcuts, at /shortcuts, which Learn more opens in place of its dialog: the
// app's shortcuts, as its shell slots name them, in ui-core's table. It loads lazily.
import { t } from '@microquant/model/core/i18n/locale';
import KeyboardShortcutsModal from '@microquant/ui-core/core/overlays/KeyboardShortcutsModal.tsx';
import { AppPage } from './AppPage.tsx';

export default function ShortcutsRoute() {
  return (
    <AppPage id="shortcuts-title" title={t('Keyboard shortcuts')} lead={t("On a Mac, ⌘ is Command; elsewhere, it's Ctrl.")} maw={1048}>
      <KeyboardShortcutsModal />
    </AppPage>
  );
}
