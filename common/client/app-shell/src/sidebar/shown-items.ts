// Which of the edition's sidebar items show now, for the sidebar and Make's dialog.
import type { SidebarItem } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';

const NO_ITEMS: SidebarItem[] = [];

/** The items that show now, each one's `useShown` called in their order, which the shell fixes. */
export function useShownItems<T extends SidebarItem>(items: T[] = NO_ITEMS as T[]): T[] {
  const shown = items.map((item) => item.useShown?.() ?? true);
  return items.filter((_, i) => shown[i]);
}
