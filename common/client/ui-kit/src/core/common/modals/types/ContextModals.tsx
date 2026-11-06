import { DeletionModal } from '../CommonDeletionModal.tsx';

export const modals = {
  DeletionModal: DeletionModal,
};

declare module '@mantine/modals' {
  export interface MantineModalsOverride {
    modals: typeof modals;
  }
}
