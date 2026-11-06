import { t } from '@microquant/model/core/i18n/locale';
import { Flex, Group, Text, UnstyledButton } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import useLayoutStore from '../../hooks/useLayoutStore.ts';
import { useOpenSearch } from './useOpenSearch.ts';

const useStyles = createStyles((theme, _, u) => ({
  titleBtn: {
    height: '100%',
    overflow: 'hidden',
    width: '100%',
    padding: '6px 12px',
    borderRadius: 'var(--mantine-radius-md)',
    [u.dark]: {
      border: `1px solid var(--mantine-color-default-border)`,
      color: theme.colors.dark[1],
    },
    [u.light]: {
      border: `1px solid var(--mantine-color-default-border)`,
      color: theme.colors.gray[7],
    },

    '&:hover': {
      [u.dark]: {
        backgroundColor: theme.colors.dark[5],
      },
      [u.light]: {
        backgroundColor: theme.colors.gray[1],
      },
    },
  },
  searchBarIcon: {
    color: theme.colors.gray[5],
  },
  searchBarIconColored: {
    color: theme.colors.customPrimary,
  },
}));

const SearchBar = () => {
  // ** global state ** //
  const { classes } = useStyles();

  const pageTitle = useLayoutStore((state) => state.pageTitle);
  const openSearch = useOpenSearch();

  // ** handlers ** //
  return (
    <UnstyledButton
      className={classes.titleBtn}
      onClick={openSearch}
      aria-label={t('Search for dashboards, Logic Bricks, and more')}
    >
      <Flex justify="space-between" wrap="nowrap">
        <Group wrap="nowrap">
          <CustomIconWrapper
            icon="tabler:search"
            size="sm"
            className={classes.searchBarIcon}
          />
          {pageTitle && (
            <Text
              style={{
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {pageTitle}
            </Text>
          )}
        </Group>
      </Flex>
    </UnstyledButton>
  );
};
export default SearchBar;
