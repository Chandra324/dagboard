import { create } from 'zustand';

/**
 * What the open dagboard's page adds to the toolbar's ⋯ where the toolbar shows, else to
 * the main menu: Reset and Delete dagboard, which the edit footer had. Each asks first.
 */
interface DagboardMenu {
  /** Puts the dagboard back as it was saved, while it has changes, its inputs' too */
  reset?: () => void;
  /** Deletes the dagboard and leads home, once it has been saved */
  remove?: () => void;
}

/** The open dagboard's part of the menus, which its page sets while it's open. */
export const useDagboardMenuStore = create<{ menu?: DagboardMenu }>(() => ({}));
