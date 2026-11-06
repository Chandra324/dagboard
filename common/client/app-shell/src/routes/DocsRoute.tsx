// The docs, at /docs and /docs/$page, which Learn more's Docs opens: a page of the edition's
// docs (its `docs` slot), loaded when it opens, with the docs' menu beside it, or above it on
// a phone, and the next page under it. A link to another page, or to one of the app's, opens in this
// tab, and one to Make or Settings opens it, as the app's own buttons do. It loads lazily, so the
// home stays light.
import { t } from '@microquant/model/core/i18n/locale';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';
import { useEffect, type MouseEvent } from 'react';
import { Anchor, Box, Group, NavLink, Select, Skeleton, Stack, Text, Typography } from '@mantine/core';
import { useShellSlots, type DocPage, type DocsSlot } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { openSettings } from '@microquant/ui-core/core/user-settings/openSettings.ts';
import NotFoundPage from '@microquant/ui-core/core/utility-pages/NotFoundPage.tsx';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams } from '@tanstack/react-router';
import { openMakeDialog } from '../make/make.ts';
import { AppPage } from './AppPage.tsx';
import '../docs/docs.css';

/** What a docs link of `app:<action>` opens: Make, or Settings at a section. */
export function docAction(action: string): (() => void) | undefined {
  if (action === 'make') return openMakeDialog;
  const section = /^settings\/([a-z-]+)$/.exec(action)?.[1];
  return section === undefined ? undefined : () => openSettings(section);
}

/** The page's link in the menus: /docs for the first page, else /docs/<path>. */
const pageLink = (docs: DocsSlot, page: DocPage) => ({ to: page === docs.home ? '/docs' : `/docs/${page.path}` });

/** The page at `path`, the first page for none, or undefined for a path that names none. */
function docPage(docs: DocsSlot, path: string | undefined): DocPage | undefined {
  return path === undefined ? docs.home : docs.pages.find((page) => page.path === path);
}

/** The page after `page` in the menu's order, or none after the last. */
function nextDoc(docs: DocsSlot, page: DocPage): DocPage | undefined {
  return page === docs.home ? docs.pages[0] : docs.pages[docs.pages.indexOf(page) + 1];
}

/** The docs' menu, beside the page from a tablet's width up. */
function DocsMenu({ docs, current }: { docs: DocsSlot; current: DocPage }) {
  return (
    <Box component="nav" aria-label={t('Docs')} visibleFrom="md" w={208} style={{ flexShrink: 0, position: 'sticky', top: 0 }}>
      <Stack gap={2}>
        {[docs.home, ...docs.pages].map((page) => (
          <NavLink
            key={page.path}
            component={Link}
            {...pageLink(docs, page)}
            // /docs is the first page's alone, not the others' too
            activeOptions={{ exact: true }}
            label={page.title}
            active={page === current}
            aria-current={page === current ? 'page' : undefined}
            style={{ borderRadius: 6 }}
          />
        ))}
      </Stack>
    </Box>
  );
}

/** The docs' menu as a picker, above the page on a phone. */
function DocsPicker({ docs, current }: { docs: DocsSlot; current: DocPage }) {
  const navigate = useNavigate();
  return (
    <Select
      hiddenFrom="md"
      aria-label={t('Docs page')}
      data={[docs.home, ...docs.pages].map((page) => ({ value: page.path, label: page.title }))}
      value={current.path}
      allowDeselect={false}
      comboboxProps={{ withinPortal: true }}
      onChange={(path) => {
        const page = path === null ? undefined : docPage(docs, path === docs.home.path ? undefined : path);
        if (page !== undefined) void navigate(pageLink(docs, page));
      }}
    />
  );
}

export default function DocsRoute() {
  const { docs } = useShellSlots();
  const { page: path } = useParams({ strict: false });
  // The first page's path is no page: it's at /docs. Nor are the docs that the edition doesn't load, the host's pages
  const page = docs?.load === undefined || path === docs.home.path ? undefined : docPage(docs, path);
  const { data: doc } = useQuery({
    queryKey: ['docs', page?.path],
    queryFn: () => docs!.load!(page!),
    enabled: page !== undefined,
    staleTime: Infinity,
  });
  const navigate = useNavigate();
  const hash = useLocation({ select: (location) => location.hash });

  // A link to a heading, from another page or this one, scrolls to it once the page shows
  useEffect(() => {
    if (doc !== undefined && hash) document.getElementById(hash)?.scrollIntoView();
  }, [doc, hash]);

  // The app's own links open in this tab, and Make or Settings opens, unless a key asks for a new tab
  const onClick = (event: MouseEvent<HTMLElement>) => {
    const anchor = (event.target as Element).closest('a');
    if (anchor === null || event.defaultPrevented) return;
    const action = anchor.dataset.action;
    if (action !== undefined) {
      event.preventDefault();
      docAction(action)?.();
      return;
    }
    const to = anchor.dataset.to;
    if (to === undefined || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const [pathname, linked] = to.split('#');
    void navigate({ to: pathname, hash: linked });
  };

  if (docs === undefined || page === undefined) return <NotFoundPage />;
  const next = nextDoc(docs, page);
  return (
    <AppPage id="docs-title" title={page.title} maw={1080}>
      <DocsPicker docs={docs} current={page} />
      <Group align="flex-start" gap={40} wrap="nowrap">
        <DocsMenu docs={docs} current={page} />
        <Stack gap={24} miw={0} style={{ flex: 1 }}>
          {doc === undefined ? (
            <Stack gap={12} aria-busy="true">
              <Skeleton h={16} />
              <Skeleton h={16} />
              <Skeleton h={16} w="60%" />
            </Stack>
          ) : (
            <Typography p={0}>
              {/* The edition's own pages, with their links placed when it builds */}
              <div className="docs-page" data-testid="docs-page" onClick={onClick} dangerouslySetInnerHTML={{ __html: doc.html }} />
            </Typography>
          )}
          <Text data-testid="docs-next">
            {next === undefined ? (
              tNodes('Back to the {docs}', {
                docs: (
                  <Anchor component={Link} to="/docs">
                    {t('docs')}
                  </Anchor>
                ),
              })
            ) : (
              tNodes('Next: {page}', {
                page: (
                  <Anchor component={Link} {...pageLink(docs, next)}>
                    {next.title}
                  </Anchor>
                ),
              })
            )}
          </Text>
        </Stack>
      </Group>
    </AppPage>
  );
}
