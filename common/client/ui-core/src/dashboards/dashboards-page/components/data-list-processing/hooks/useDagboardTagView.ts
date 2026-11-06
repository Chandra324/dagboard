import { create } from 'zustand';

import { useAppearance } from '../../../../../core/appearance/hooks/useAppearance.ts';

/**
 * How the Dagboards page shows the dagboards' tags: as chips next to each dagboard, with a
 * bar of chips that filters by tag, as sections by tag, or not at all.
 */
export type DagboardTagView = 'chips' | 'grouped' | 'hidden';

const TAG_VIEWS: readonly DagboardTagView[] = ['chips', 'grouped', 'hidden'];

/** The view the appearance's `homepage.dashboardTags` names, else chips. */
export function tagViewOf(value: unknown): DagboardTagView {
  return TAG_VIEWS.includes(value as DagboardTagView)
    ? (value as DagboardTagView)
    : 'chips';
}

// The view picked on the page, which lasts for the session
const useSessionTagView = create<{
  view?: 'chips' | 'grouped';
  setView: (view: 'chips' | 'grouped') => void;
}>((set) => ({
  setView: (view) => set({ view }),
}));

/**
 * The tag view: the one picked on the page in this session, else the appearance's. Where the
 * appearance hides the tags, the page has no tags to show either way. The setter picks one for the
 * session, and leaves the appearance as it is.
 */
export function useDagboardTagView(): readonly [
  DagboardTagView,
  (view: 'chips' | 'grouped') => void,
] {
  const appearance = tagViewOf(useAppearance('homepage').dashboardTags);
  const { view, setView } = useSessionTagView();
  return [
    appearance === 'hidden' ? 'hidden' : (view ?? appearance),
    setView,
  ] as const;
}

/** Forgets the view picked on the page, as a new session does. For tests. */
export function resetSessionTagView(): void {
  useSessionTagView.setState({ view: undefined });
}
