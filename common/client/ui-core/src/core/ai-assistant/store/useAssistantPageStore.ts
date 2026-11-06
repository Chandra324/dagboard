import { useEffect } from 'react';
import { create } from 'zustand';

/** The page the assistant's sidebar is beside, which the user's questions are about. */
export interface AssistantPage {
  kind: 'dagboard' | 'brick';
  /** Where it's kept: `<bucket>/<id>` for a dagboard, `<bucket>/<name>` for a brick */
  path: string;
  /** Its name as the page shows it */
  title: string;
}

export const useAssistantPageStore = create<{ page?: AssistantPage }>(
  () => ({})
);

/** Tells the assistant the page beside it while the page is open, if `page` names one. */
export function useProvideAssistantPage(page: AssistantPage | undefined) {
  const { kind, path, title } = page ?? {};
  useEffect(() => {
    if (kind === undefined || path === undefined || title === undefined)
      return undefined;
    const provided = { kind, path, title };
    useAssistantPageStore.setState({ page: provided });
    return () => {
      // Another page may have said its own already
      if (useAssistantPageStore.getState().page === provided)
        useAssistantPageStore.setState({ page: undefined });
    };
  }, [kind, path, title]);
}

// The line a question starts with, which the panel hides and shows as its own caption. The path
// runs to the line's end, since a single-user dagboard's id is its name, which can hold "(", ")"
// and "]".
const PAGE_LINE = /^\[On the (dagboard|brick) "(.*)" \((.*)\)\]\n/;

/**
 * The question as the assistant gets it: with the page it was asked beside first, so that "Explain
 * this dagboard" and "Ask for a change" act on it without the user naming it.
 */
export function withPage(question: string, page: AssistantPage | undefined) {
  return page
    ? `[On the ${page.kind} "${page.title}" (${page.path})]\n${question}`
    : question;
}

/** A question as the user asked it, and the page it was asked beside, if any. */
export function pageOf(content: string): {
  question: string;
  page?: AssistantPage;
} {
  const match = PAGE_LINE.exec(content);
  if (!match) return { question: content };
  const [line, kind, title = '', path = ''] = match;
  return {
    question: content.slice(line.length),
    page: { kind: kind as AssistantPage['kind'], title, path },
  };
}
