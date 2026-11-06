import { create } from 'zustand';

import type { OverlayType } from '../types/OverlayType.ts';

interface ModalStoreHook {
  activeOverlay: OverlayType | null;
  setActiveOverlay: (activeOverlay: OverlayType | null) => void;
  /** The dagboards' inputs drawers on the page, which the header's button opens on a phone */
  inputsDrawers: number;
}

const useOverlayStore = create<ModalStoreHook>((set) => ({
  activeOverlay: null,
  setActiveOverlay: (activeOverlay) => {
    set(() => ({ activeOverlay }));
  },
  inputsDrawers: 0,
}));

export default useOverlayStore;
