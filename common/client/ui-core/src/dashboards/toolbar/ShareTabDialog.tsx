// The Share dialog of a brick, from its page, or of a space, from the dagboard list: the
// edition's share tab alone, which the dagboard's Share dialog has as its first tab, for
// what's kept in the org and bucket it's given. An edition without the tab has no such Share.
import { t } from '@microquant/model/core/i18n/locale';
import { Modal } from '@mantine/core';

import {
  useShellSlotsIfAny,
  type ShareTarget,
} from '../../core/layouts/main-layout/ShellSlots.tsx';

/** Whether the edition has a share tab, so that a brick's page and the list offer Share. */
export function useHasShareTab(): boolean {
  return useShellSlotsIfAny().shareTab !== undefined;
}

/**
 * The dialog, titled "Share <title>", with the edition's tab for the brick, or for the space alone
 * without `item`. Nothing shows without the edition's tab.
 */
export function ShareTabDialog({
  title,
  opened,
  onClose,
  ...shared
}: ShareTarget & {
  /** What the dialog's title names: the brick's name, or the space's label */
  title: string;
  opened: boolean;
  onClose: () => void;
}) {
  // ** global state ** //
  const { shareTab } = useShellSlotsIfAny();

  if (shareTab === undefined) {
    return null;
  }
  return (
    <Modal opened={opened} onClose={onClose} title={t('Share {name}', { name: title })} size="lg">
      <shareTab.Panel {...shared} />
    </Modal>
  );
}
