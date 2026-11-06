import { t } from '@microquant/model/core/i18n/locale';
import type { ReactNode } from 'react';
import { ActionIcon, Card, Group, Highlight, Text } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { CustomStack } from '@microquant/ui-kit/core/custom/CustomStack.tsx';
import { Link } from '@tanstack/react-router';

import useAppRouter from '../hooks/useAppRouter.tsx';

const useStyles = createStyles((theme, _, u) => ({
  card: {
    [u.dark]: {
      backgroundColor: theme.colors.dark[6],
    },
    [u.light]: {
      backgroundColor: theme.colors.gray[0],
    },
  },

  title: {
    fontFamily: `Greycliff CF, ${theme.fontFamily}`,
    fontWeight: 700,
  },

  item: {
    display: 'flex',
    flexDirection: 'column',
    cursor: 'pointer',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    borderRadius: theme.radius.md,
    transition: 'box-shadow 150ms ease, transform 100ms ease',
    height: '100%',

    '&:hover': {
      transform: 'scale(1.05)',
      zIndex: 1,
    },
  },
  cardTitle: {
    fontFamily: 'var(--font-raleway)',
    userSelect: 'none',
  },
  cardDetails: {
    userSelect: 'none',
  },
}));

export function AnimatedCard({
  icon,
  title,
  titlePrefix,
  description,
  onClick,
  isFavorite,
  addFavorite,
  href,
  'data-tour': dataTour,
  highlight = '',
  tags,
  ...otherProps
}: {
  icon?: string;
  title: string;
  titlePrefix?: string;
  description?: string;
  isFavorite?: boolean;
  addFavorite?: () => void;
  onClick?: () => void;
  href?: string;
  'data-tour'?: string;
  highlight?: string;
  /** What the card shows under its title, such as its tags */
  tags?: ReactNode;
  className?: string;
}) {
  const { classes } = useStyles();

  const handleClick = () => {
    if (onClick) {
      onClick();
    }
  };

  return (
    <AnimatedCardWrapper
      handleClick={handleClick}
      href={href}
      dataTour={dataTour}
      {...otherProps}
    >
      {isFavorite != undefined && (
        <ActionIcon
          data-tour="Add to favorites"
          style={{ position: 'absolute', top: 8, right: 8 }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            addFavorite && addFavorite();
          }}
          className={isFavorite ? undefined : 'non-favorite'}
          aria-label={t('Add to favorites')}
        >
          <CustomIcon
            icon={isFavorite ? 'tabler:star-filled' : 'tabler:star'}
            color={isFavorite ? 'yellow' : undefined}
          />
        </ActionIcon>
      )}

      <CustomStack clamped align="center">
        {icon && (
          <CustomIcon icon={icon} size="lg" color="var(--mantine-color-text)" />
        )}

        <Group align="center" gap={4} justify="center">
          {titlePrefix && (
            <Text
              c="dimmed"
              className={classes.cardDetails}
              sx={(theme) => ({ fontSize: theme.headings.sizes.h4.fontSize })}
            >
              {`${titlePrefix} /`}
            </Text>
          )}

          <Highlight
            highlight={highlight}
            sx={(theme) => ({
              textAlign: 'center',
              '&>span': {
                fontSize: theme.headings.sizes.h4.fontSize,
              },
            })}
          >
            {title}
          </Highlight>
        </Group>

        {tags && (
          <Group w="100%" justify="center" gap={4}>
            {tags}
          </Group>
        )}

        {description && (
          // As wide as the card at most: since Mantine 8 an accordion's text breaks a word only once
          // it overflows, so a long name, such as a brick's, would widen it
          <Highlight
            highlight={highlight}
            fz="sm"
            c="dimmed"
            lineClamp={3}
            maw="100%"
            className={classes.cardDetails}
            sx={{ textAlign: 'center' }}
          >
            {description}
          </Highlight>
        )}
      </CustomStack>
    </AnimatedCardWrapper>
  );
}

const AnimatedCardWrapper = ({
  href,
  handleClick,
  children,
  dataTour,
  ...otherProps
}: {
  href?: string;
  handleClick: () => void;
  children: ReactNode;
  dataTour?: string;
}) => {
  const { push } = useAppRouter();

  if (href) {
    return (
      <Card
        data-tour={dataTour}
        component={Link}
        to={href}
        onClick={(e) => {
          e.preventDefault();
          push(href);
        }}
        shadow="md"
        radius="md"
        tabIndex={0}
        sx={{
          cursor: 'pointer',
          transition: 'box-shadow 150ms ease, transform 100ms ease',
          height: '100%',

          '& .non-favorite': {
            display: 'none',
          },

          '&:hover': {
            transform: 'scale(1.05)',
            zIndex: 1,

            '& .non-favorite': {
              display: 'block',
            },
          },

          '&:focus-within': {
            outline: '2px solid var(--mantine-primary-color-filled)',
            outlineOffset: '2px',
          },
        }}
        {...otherProps}
      >
        {children}
      </Card>
    );
  } else {
    return (
      <Card
        data-tour={dataTour}
        shadow="md"
        radius="md"
        onClick={handleClick}
        tabIndex={0}
        sx={{
          cursor: 'pointer',
          transition: 'box-shadow 150ms ease, transform 100ms ease',
          height: '100%',

          '& .non-favorite': {
            display: 'none',
          },

          '&:hover': {
            transform: 'scale(1.05)',
            zIndex: 1,

            '& .non-favorite': {
              display: 'block',
            },
          },

          '&:focus-within': {
            outline: '2px solid var(--mantine-primary-color-filled)',
            outlineOffset: '2px',
          },
        }}
        {...otherProps}
      >
        {children}
      </Card>
    );
  }
};
