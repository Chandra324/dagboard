// The links to the docs' pages and the legal documents: the shell's routes, or, when the
// edition's `sitePages` names them, the host's own pages, which the link loads, such as the
// single-user app's, which are the dagboard.ai site's; or beside the page the user has open.
import { legalPage } from '@microquant/contracts/legal';
import type { PageLink, SitePages } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { useRouter } from '@tanstack/react-router';

/** The link to the docs' page at `page`, or to their first page without it. */
export const docsLink = (site: SitePages | undefined, page?: string): PageLink =>
  site === undefined ? { to: page === undefined ? '/docs' : `/docs/${page}` } : { to: site.docs(page), reloadDocument: true };

/** The link to the legal document at `path`. */
export const legalLink = (site: SitePages | undefined, path: string): PageLink =>
  site === undefined ? { to: legalPage(path) } : { to: site.legal(path), reloadDocument: true };

/**
 * What opens a link beside what the user has open, such as a draft: a route in this tab, or the
 * host's page in a tab of its own, so this one stays as it is.
 */
export function useOpenBeside(): (link: PageLink) => void {
  const router = useRouter();
  return (link) => {
    if (link.reloadDocument) {
      window.open(router.buildLocation({ to: link.to }).publicHref, '_blank', 'noopener');
    } else {
      void router.navigate(link);
    }
  };
}
