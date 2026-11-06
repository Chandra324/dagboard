// The docs' pages and headings that match a search, which Search lists after the dagboards
// and bricks: first the pages whose title matches, then the headings, then the pages whose line
// matches. Each opens its page, at the heading: the shell's, or the host's.
import { t } from '@microquant/model/core/i18n/locale';
import { Box, Divider, Group, Text } from '@mantine/core';
import { useShellSlots, type DocHeading, type DocPage, type DocsSlot } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { SpotlightAction } from '@microquant/ui-core/core/overlays/spotlight/SpotlightAction.tsx';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { docsLink } from '../page-links.ts';

/** The most results Search lists. */
export const DOCS_RESULTS = 6;

/** A page that matches a search, or one of its headings. */
export interface DocResult {
  page: DocPage;
  heading?: DocHeading;
}

/**
 * The pages of `docs` and their `headings`, by the page's path, that hold `query`, ignoring case,
 * best first, DOCS_RESULTS at most.
 */
export function searchDocs(docs: DocsSlot, headings: Record<string, DocHeading[]>, query: string): DocResult[] {
  const text = query.trim().toLowerCase();
  if (text === '') return [];
  const matches = (words: string) => words.toLowerCase().includes(text);
  const ranked = [docs.home, ...docs.pages].flatMap((page): (DocResult & { rank: number })[] => [
    ...(matches(page.title) ? [{ rank: 0, page }] : matches(page.description) ? [{ rank: 2, page }] : []),
    ...(headings[page.path] ?? []).filter((heading) => matches(heading.text)).map((heading) => ({ rank: 1, page, heading })),
  ]);
  return ranked
    .sort((a, b) => a.rank - b.rank)
    .slice(0, DOCS_RESULTS)
    .map(({ page, heading }) => (heading === undefined ? { page } : { page, heading }));
}

export default function DocsSearch({ docs, query }: { docs: DocsSlot; query: string }) {
  const navigate = useNavigate();
  const { sitePages } = useShellSlots();
  const { data: headings } = useSuspenseQuery({ queryKey: ['docs-headings'], queryFn: docs.loadHeadings, staleTime: Infinity });
  const results = searchDocs(docs, headings, query);
  if (results.length === 0) return null;
  return (
    <Box w="100%" data-testid="spotlight-docs">
      <Divider my="4px" />
      <Group gap="xs" wrap="nowrap" pt="xs" pb={4} mx="md">
        <CustomIconWrapper icon="tabler:book" />
        <Text fw={600} size="sm">
          {t('Docs')}
        </Text>
      </Group>
      {results.map(({ page, heading }) => (
        <SpotlightAction
          key={`${page.path}#${heading?.id ?? ''}`}
          id={`docs:${page.path}#${heading?.id ?? ''}`}
          label={heading?.text ?? page.title}
          description={heading === undefined ? page.description : page.title}
          leftSection={<CustomIconWrapper icon={heading === undefined ? 'tabler:file-text' : 'tabler:hash'} />}
          onTrigger={() => void navigate({ ...docsLink(sitePages, page === docs.home ? undefined : page.path), hash: heading?.id })}
        />
      ))}
    </Box>
  );
}
