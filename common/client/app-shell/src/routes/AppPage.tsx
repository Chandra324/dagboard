// The frame of Learn more's pages in the app: About, Keyboard shortcuts and Licences, beside
// the sidebar, scrolled in the page's area, with their title as the page's heading, as Pro &
// Enterprise's is, and the browser tab's title.
import type { ReactNode } from 'react';
import { Box, ScrollArea, Stack, Text, Title } from '@mantine/core';
import { usePageTitle } from '@microquant/ui-core/core/overlays/DocumentTitleSyncronizer.tsx';

interface AppPageProps {
  /** The heading's id, which the page is labelled by. */
  id: string;
  title: string;
  /** A line under the title. */
  lead?: ReactNode;
  /** The widest the page's column is, in pixels. */
  maw?: number;
  children: ReactNode;
}

export function AppPage({ id, title, lead, maw = 840, children }: AppPageProps) {
  // The tab says the page's title too
  usePageTitle(title);
  return (
    <ScrollArea h="100%" w="100%" scrollbars="y">
      <Box component="article" aria-labelledby={id} maw={maw} mx="auto" px={24} pt={{ base: 24, sm: 48 }} pb={56}>
        <Stack gap={24}>
          <Stack gap={6}>
            <Title order={1} id={id} fz={32} lh={1.15} lts="-0.02em">
              {title}
            </Title>
            {lead !== undefined && <Text c="dimmed">{lead}</Text>}
          </Stack>
          {children}
        </Stack>
      </Box>
    </ScrollArea>
  );
}
