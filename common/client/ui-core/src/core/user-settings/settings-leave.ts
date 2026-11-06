import { create } from 'zustand';

/**
 * What the open section does before the Settings dialog closes or shows another section, such as
 * the appearance editor asking whether to discard its changes: it calls `go` to leave, or
 * doesn't, to stay.
 */
export const useSettingsLeaveStore = create<{
  leave?: (go: () => void) => void;
}>(() => ({}));

/** Leaves through the open section's guard, where it set one. */
export function leaveSettings(go: () => void) {
  const { leave } = useSettingsLeaveStore.getState();
  if (leave) leave(go);
  else go();
}
