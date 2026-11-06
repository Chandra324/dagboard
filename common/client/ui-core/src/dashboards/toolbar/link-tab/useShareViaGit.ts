import useOverlayStore from '../../../core/hooks/useOverlayStore.ts';

/** Closes the dialog, with `onClose`, and opens Share via git. */
export function useShareViaGit(onClose: () => void): () => void {
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  return () => {
    onClose();
    setActiveOverlay({ type: 'shareRepo' });
  };
}
