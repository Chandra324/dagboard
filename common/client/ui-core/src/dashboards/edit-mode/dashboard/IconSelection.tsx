import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import {
  Box,
  Card,
  Center,
  Grid,
  LoadingOverlay,
  ScrollArea,
  Stack,
  Tooltip,
  UnstyledButton,
  type ButtonProps,
} from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import { useDebouncedValue } from '@mantine/hooks';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';

import { useShellSlots } from '../../../core/layouts/main-layout/ShellSlots.tsx';

const useStyles = createStyles((theme, _, u) => ({
  iconWrapper: {
    cursor: 'pointer',
    height: '100%',
    width: '100%',
    '&:hover': {
      [u.dark]: {
        backgroundColor: theme.colors.customPrimary![7],
      },
      [u.light]: {
        backgroundColor: theme.colors.customPrimary![0],
      },
      color: theme.colors['dark'][7],
    },
    // The chosen icon in the primary button's colors, which keep it readable in both schemes and
    // for an appearance's own primary color
    '&.active': {
      backgroundColor: 'var(--mantine-primary-color-filled)',
      color: 'var(--mantine-primary-color-contrast)',
    },
  },
}));

interface IconSelectionProps extends ButtonProps {
  defaultSearch?: string;
  label?: string;
  activeIcon?: string;
  onSelect: (icon: string) => void;
}

interface IconifyCollection {
  name: string;
  total: number;
  author: { name: string; url: string };
  license: { title: string; url: string };
  samples: string[];
  height: number;
  category: string;
  palette: boolean;
}

interface IconifySearchResponse {
  icons: string[];
  total: number;
  limit: number;
  start: number;
  collections: Record<string, IconifyCollection>;
  request: {
    query: string;
  };
}

/** Searches all of Iconify, through its API, for each term of the query, as `term` or `prefix:term`. */
async function searchIconify(query: string): Promise<string[]> {
  const terms = query.replaceAll(',', ' ').match(/[^\s,]+/g) || [];

  const fetches = terms.map((term) => {
    const [prefixOrQuery, queryOrUndefined] = term.split(':');
    const prefix = term.includes(':') ? prefixOrQuery : undefined;
    const q = term.includes(':') ? queryOrUndefined || '' : prefixOrQuery || '';

    const url = new URL('https://api.iconify.design/search');

    // query param is required
    url.searchParams.set('query', q);

    // prefix is optional
    if (prefix) url.searchParams.set('prefix', prefix);

    return fetch(url.toString())
      .then((resp) => (resp.ok ? resp.json() : { icons: [] }))
      .then((data: IconifySearchResponse) => data.icons);
  });

  const batches = await Promise.all(fetches);

  return batches.flat();
}

export const IconSelection = ({
  defaultSearch,
  activeIcon,
  onSelect,
}: IconSelectionProps) => {
  const { classes } = useStyles();
  const { searchIcons = searchIconify } = useShellSlots();

  const [intermediateSearchQuery, setIntermediateSearchQuery] = useState(
    defaultSearch
      ? defaultSearch.replaceAll('-', ' ').replaceAll('_', ' ')
      : 'dashboard'
  );

  const [searchQuery] = useDebouncedValue(intermediateSearchQuery, 500);

  const { data: iconItems, isFetching } = useQuery({
    queryKey: ['icons', searchQuery],
    queryFn: () => searchIcons(searchQuery),
    initialData: searchQuery == '' ? [] : undefined,
    enabled: searchQuery != '',
  });

  return (
    <Stack px="xs">
      <CustomTextInput
        placeholder={t('chart, math, dashboard...')}
        aria-label={t('Search icons')}
        value={intermediateSearchQuery}
        onChange={(e) => setIntermediateSearchQuery(e.currentTarget.value)}
        data-autofocus
        onKeyDown={(e) => {
          e.key === 'Enter' && e.preventDefault();
        }}
      />
      <ScrollArea h={290} scrollbars="y">
        <Grid>
          {isFetching ? (
            <Grid.Col span={12}>
              <Box h="300" pos="relative">
                <LoadingOverlay visible />
              </Box>
            </Grid.Col>
          ) : (
            (iconItems || []).map((icon) => {
              return (
                <Grid.Col span={2} key={icon}>
                  <Tooltip label={icon} position="bottom">
                    {/* A button named by the icon, so a keyboard reaches and picks it */}
                    <Card
                      renderRoot={(props) => <UnstyledButton {...props} />}
                      aria-label={icon}
                      aria-pressed={activeIcon == icon}
                      style={{ aspectRatio: 1 }}
                      shadow="md"
                      withBorder
                      className={clsx(
                        classes.iconWrapper,
                        activeIcon == icon ? 'active' : undefined
                      )}
                      onClick={() => {
                        onSelect(icon);
                      }}
                    >
                      <Center h="100%">
                        <CustomIcon icon={icon} size="lg" />
                      </Center>
                    </Card>
                  </Tooltip>
                </Grid.Col>
              );
            })
          )}
        </Grid>
      </ScrollArea>
    </Stack>
  );
};
