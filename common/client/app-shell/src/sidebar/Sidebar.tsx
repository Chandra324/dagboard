// The sidebar, in ui-core's navbar slot, in place of its header, on every page,
// and the one menu: a tinted panel with the
// logo, Make as a full-width button, which opens Make's dialog, and Search as a field at the
// top; the shell's sections, such as the samples, then the favorites and the ones opened last, as
// Settings → Home says: by default one group per kind, Dagboards, Bricks and Link Bricks,
// each with its favorites first, starred, then the ones opened last, under small mono
// labels, each dagboard with a dot of its colour and each brick with its kind's icon, and each row
// with a star that stars or unstars it on hover, and one of a source the user added beside
// the workspace with that source's title under its name; and at the foot Learn more, whose menu
// opens upwards, the shell's entries, such as
// Link AI as a card while no AI is linked, and Settings. Its collapse button turns it into a rail of
// icons with tooltips, which starts with the edition's symbol where the sidebar has the logo,
// where Make is filled and each group is a menu, its icon in the sidebar's icon
// colour, the bricks' the plain brick, and its expand
// button turns it back. It's the left drawer,
// with no close button, as it's never closed: on a phone it's a sheet that the
// header's menu button opens and its collapse button closes, as the scrim, a swipe and Escape do, and
// never a rail. N opens Make's dialog, as ⌘ + K opens Search, when the focus isn't in a field: keys
// that only Learn more's Keyboard shortcuts shows.
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { ActionIcon, Box, Button, Group, Menu, NavLink, ScrollArea, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import { useHotkeys } from '@mantine/hooks';
import { t } from '@microquant/model/core/i18n/locale';
import useLayoutStore from '@microquant/ui-core/core/hooks/useLayoutStore.ts';
import { useLeftDrawer, useWide } from '@microquant/ui-core/core/layouts/main-layout/drawers/drawer-store.ts';
import MainLogo from '@microquant/ui-core/core/layouts/main-layout/header/MainLogo.tsx';
import { useShellSlots, type SidebarItem } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { useOpenSearch } from '@microquant/ui-core/core/overlays/spotlight/useOpenSearch.ts';
import { useUserSettingsMutations } from '@microquant/ui-core/core/user-settings/index.ts';
import { openSettings } from '@microquant/ui-core/core/user-settings/openSettings.ts';
import { typesToSearch } from '@microquant/ui-core/dashboards/dashboards-page/components/data-list-processing/hooks/useDashboardsPageKeybindings.ts';
import { FavoriteStar } from '@microquant/ui-core/dashboards/toolbar/FavoriteStar.tsx';
import { OVER_THE_PAGE } from '@microquant/ui-core/dashboards/toolbar/useFullView.ts';
import CustomIconWrapper, { type CustomIconProps } from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { BRICK_ICON, DAGBOARD_FUNCTION_ICON, LINK_BRICK_ICON, SEARCH_ICON } from '@microquant/ui-kit/core/utils/constants.ts';
import { inCodeEditor } from '@microquant/ui-kit/core/utils/code-editor.ts';
import type { BrandMark } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import { Link, useLocation } from '@tanstack/react-router';
import { useHomeSettings } from '../home/settings.ts';
import { MAKE_ICON, openMakeDialog } from '../make/make.ts';
import { sidebarGroups, type SidebarGroup } from './groups.ts';
import { LearnMore } from './LearnMore.tsx';
import { useShownItems } from './shown-items.ts';
import { useBricks, useDagboards, type RecentItem } from './useRecentItems.ts';

const COLLAPSE_ICON = 'tabler:layout-sidebar-left-collapse';
const EXPAND_ICON = 'tabler:layout-sidebar-left-expand';
const DAGBOARDS_ICON = 'tabler:layout-dashboard';
const FAVORITES_ICON = 'tabler:star';
const LEARN_MORE_ICON = 'tabler:help-circle';
const SETTINGS_ICON = 'tabler:settings';

/** The dots' colours, which a dagboard gets from its name: the canvas's teal, amber and blue. */
const DOT_COLORS = ['#2F8F94', '#D9822B', '#5D7CC4'];

/**
 * The canvas's colours, as variables of the sidebar, and their dark counterparts. The muted text is
 * the nearest of the app's greys that passes AA on the panel, gray.7, and in dark the theme's dimmed
 * text, as dark.2 doesn't.
 */
export const LIGHT = {
  '--sidebar-panel': '#F4F7F7',
  '--sidebar-line': '#E2E8EA',
  '--sidebar-ink': '#10212A',
  '--sidebar-on-ink': '#FFFFFF',
  '--sidebar-text': '#26373E',
  '--sidebar-muted': '#55676E',
  '--sidebar-hover': '#E8EEEF',
  '--sidebar-field': '#FFFFFF',
  '--sidebar-field-line': '#DCE4E6',
  '--sidebar-accent': '#1F7A7F',
  '--sidebar-accent-line': '#9CC9CB',
  '--sidebar-brick': '#9A5B0C',
};
export const DARK: typeof LIGHT = {
  '--sidebar-panel': 'var(--mantine-color-dark-8)',
  '--sidebar-line': 'var(--mantine-color-dark-4)',
  '--sidebar-ink': 'var(--mantine-color-gray-0)',
  '--sidebar-on-ink': 'var(--mantine-color-dark-9)',
  '--sidebar-text': 'var(--mantine-color-dark-0)',
  '--sidebar-muted': 'var(--mantine-color-dimmed)',
  '--sidebar-hover': 'var(--mantine-color-dark-6)',
  '--sidebar-field': 'var(--mantine-color-dark-7)',
  '--sidebar-field-line': 'var(--mantine-color-dark-4)',
  '--sidebar-accent': '#5FB3B7',
  '--sidebar-accent-line': '#2F6F73',
  '--sidebar-brick': '#E5A04A',
};

const MONO = 'var(--mantine-font-family-monospace)';

const useStyles = createStyles((_theme, { mark }: { mark: BrandMark | undefined }, u) => ({
  panel: {
    height: '100%',
    backgroundColor: 'var(--sidebar-panel)',
    color: 'var(--sidebar-ink)',
    [u.light]: LIGHT,
    [u.dark]: DARK,
  },
  // A row: a recent one, Learn more and Settings
  item: {
    minHeight: 36,
    padding: '0 10px',
    borderRadius: 9,
    color: 'var(--sidebar-text)',
    '&:hover': { backgroundColor: 'var(--sidebar-hover)', color: 'var(--sidebar-ink)' },
    '&[data-active]': {
      backgroundColor: 'var(--sidebar-field)',
      boxShadow: '0 0 0 1px var(--sidebar-line)',
      color: 'var(--sidebar-ink)',
      fontWeight: 600,
    },
    '&[data-active]:hover': { backgroundColor: 'var(--sidebar-field)' },
  },
  itemLabel: { fontSize: 14 },
  // A row with an action, as its star, which shows with the pointer or the focus on the
  // row, or always on a screen without a pointer, and a favorite's always in a group that lists
  // other ones too
  actionRow: {
    position: 'relative',
    '& > a': { paddingRight: 34 },
    '& [data-star]': { position: 'absolute', top: 7, right: 6, opacity: 0 },
    '&:hover [data-star], &:focus-within [data-star], &[data-marked] [data-star][aria-pressed="true"]': { opacity: 1 },
    '@media (hover: none)': { '& [data-star]': { opacity: 1 } },
  },
  itemSection: { color: 'var(--sidebar-muted)', marginInlineEnd: 10 },
  make: {
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: 'var(--sidebar-ink)',
    color: 'var(--sidebar-on-ink)',
    fontWeight: 600,
    fontSize: 14.5,
    '&:hover': { backgroundColor: 'var(--sidebar-accent)', color: '#FFFFFF' },
  },
  search: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minHeight: 38,
    padding: '0 10px',
    borderRadius: 10,
    border: '1px solid var(--sidebar-field-line)',
    backgroundColor: 'var(--sidebar-field)',
    color: 'var(--sidebar-muted)',
    fontSize: 14,
    '&:hover': { borderColor: 'var(--sidebar-accent-line)' },
  },
  label: {
    fontFamily: MONO,
    fontSize: 11,
    fontWeight: 400,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: 'var(--sidebar-muted)',
    margin: 0,
  },
  empty: { padding: '4px 10px', fontSize: 13, lineHeight: 1.45, color: 'var(--sidebar-muted)' },
  dot: { flex: 'none', width: 8, height: 8, borderRadius: '50%' },
  // A favorite's mark in a rail's menu
  menuStar: { color: 'var(--mantine-color-yellow-filled)', display: 'flex' },
  // Its own colours, since the rail's menus are outside the panel
  // A brick's icon draws in its kind's colour
  brickMark: { fontFamily: MONO, fontSize: 12 },
  // A group's icon draws in the sidebar's icon colour, as the others do, Link's too, not in its
  // kind's, so none stands out
  groupIcon: { display: 'flex', '--mq-link-brick-color': 'currentColor' },
  brickName: { fontFamily: MONO, fontSize: 13.5 },
  // The source a row's dagboard or brick is in, when it isn't the workspace
  source: { fontSize: 12, color: 'var(--sidebar-muted)' },
  // A foot entry with a status, as Link AI
  card: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    padding: '0 12px',
    borderRadius: 11,
    border: '1px solid var(--sidebar-accent-line)',
    backgroundColor: 'var(--sidebar-field)',
    color: 'var(--sidebar-ink)',
    fontWeight: 600,
    fontSize: 14,
    '&:hover': { borderColor: 'var(--sidebar-accent)' },
  },
  status: { marginLeft: 'auto', fontSize: 12, fontWeight: 500, color: 'var(--sidebar-brick)' },
  foot: { borderTop: '1px solid var(--sidebar-line)', paddingTop: 8 },
  iconButton: {
    width: 40,
    height: 40,
    minWidth: 40,
    minHeight: 40,
    borderRadius: 10,
    color: 'var(--sidebar-muted)',
    '&:hover': { backgroundColor: 'var(--sidebar-hover)', color: 'var(--sidebar-ink)' },
  },
  // The rail's mark, in the wordmark's ink and teal, as the sidebar's logo has them
  railHome: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: 10,
    '&:hover': { backgroundColor: 'var(--sidebar-hover)' },
    // At the home, selected as an open row is
    '&[aria-current="page"]': { backgroundColor: 'var(--sidebar-field)', boxShadow: '0 0 0 1px var(--sidebar-line)' },
    ...(mark && {
      [u.light]: { '--brand-ink': mark.colors.light.ink, '--brand-accent': mark.colors.light.accent },
      [u.dark]: { '--brand-ink': mark.colors.dark.ink, '--brand-accent': mark.colors.dark.accent },
    }),
  },
  railNew: {
    width: 40,
    height: 40,
    minWidth: 40,
    minHeight: 40,
    borderRadius: 11,
    margin: '6px 0',
    backgroundColor: 'var(--sidebar-ink)',
    color: 'var(--sidebar-on-ink)',
    '&:hover': { backgroundColor: 'var(--sidebar-accent)', color: '#FFFFFF' },
  },
}));

type Classes = ReturnType<typeof useStyles>['classes'];

const icon = (name: CustomIconProps['icon'], size: 'sm' | 'md' = 'sm', color?: string) => <CustomIconWrapper icon={name} size={size} color={color} />;

/** A dagboard's dot, in the colour its name gives it. */
function Dot({ name, className }: { name: string; className: string }) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return <Box component="span" aria-hidden className={className} style={{ backgroundColor: DOT_COLORS[hash % DOT_COLORS.length] }} />;
}

/**
 * The router's links to the home say they're the page open (aria-current) only at the home, with any
 * search: by default the home's would on every page, which is under it.
 */
const HOME_ACTIVE = { exact: true, includeSearch: false };

/** Whether a link goes to the page open now. */
function useIsOpen(): (href: string) => boolean {
  const pathname = useLocation({ select: (location) => location.pathname });
  return (href) => decoded(href) === decoded(pathname);
}

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/**
 * N opens Make's dialog when the focus isn't in a field or a code editor. Not
 * over a dialog, a menu or a list, which would stay open over Make's, nor in the dagboard's
 * full view, which hides the sidebar, nor on a page that types the letters into its search, as the
 * Dagboards page does.
 */
function useMakeKey() {
  const fullView = useLayoutStore((state) => state.dashboardFullView);
  useHotkeys([
    [
      'n',
      (event) => {
        if (fullView || typesToSearch() || inCodeEditor(event) || document.querySelector(OVER_THE_PAGE)) return;
        event.preventDefault();
        openMakeDialog();
      },
      { preventDefault: false },
    ],
  ]);
}

/** Collapses the sidebar to its rail, or expands it, which the device remembers. */
const setRail = (rail: boolean) => useLeftDrawer.getState().setState(rail ? 'rail' : 'open');

/** Collapses the sidebar to its rail, or on a phone, where it has none, puts its sheet away. */
const collapse = (narrow: boolean) => (narrow ? useLeftDrawer.getState().close() : setRail(true));

export function Sidebar() {
  const rail = useLeftDrawer((drawer) => drawer.state === 'rail');
  const { loaderMark } = useShellSlots();
  const { classes } = useStyles({ mark: loaderMark });
  const narrow = !useWide();
  useMakeKey();
  return rail && !narrow ? <Rail classes={classes} /> : <Expanded classes={classes} narrow={narrow} />;
}

function Expanded({ classes, narrow }: { classes: Classes; narrow: boolean }) {
  const openSearch = useOpenSearch();
  const { sidebarSections, sidebarFoot } = useShellSlots();
  const sections = useShownItems(sidebarSections);
  const foot = useShownItems(sidebarFoot);
  const groups = useSidebarGroups();
  const { toggleFavoriteDashboard, toggleFavoriteBrick } = useUserSettingsMutations();
  const isOpen = useIsOpen();
  const row = { root: classes.item, label: classes.itemLabel, section: classes.itemSection };
  const toggle = ({ dagboard, id }: RecentItem) =>
    void (dagboard ? toggleFavoriteDashboard(dagboard.org, dagboard.dashboardId, dagboard.bucket) : toggleFavoriteBrick(id));

  return (
    <Stack className={classes.panel} gap={18} px={12} pt={12} pb={12} data-testid="sidebar">
      <Group justify="space-between" wrap="nowrap" pr={6} pl={10} mih={30} style={{ flexShrink: 0 }}>
        <UnstyledButton component={Link} to="/" aria-label={t('Home')} activeOptions={HOME_ACTIVE} style={{ display: 'flex' }}>
          <MainLogo h={22} />
        </UnstyledButton>
        <Tooltip label={t('Collapse the sidebar')}>
          <ActionIcon variant="subtle" className={classes.iconButton} aria-label={t('Collapse the sidebar')} onClick={() => collapse(narrow)}>
            {icon(COLLAPSE_ICON)}
          </ActionIcon>
        </Tooltip>
      </Group>

      <Stack gap={10} style={{ flexShrink: 0 }}>
        <Button fullWidth className={classes.make} leftSection={icon(MAKE_ICON)} onClick={openMakeDialog} data-testid="sidebar-make">
          {t('Make')}
        </Button>
        <UnstyledButton className={classes.search} onClick={openSearch} aria-label={t('Search')}>
          {icon(SEARCH_ICON)}
          {t('Search')}
        </UnstyledButton>
      </Stack>

      {/* The padding is the viewport's, which clips, so the active row's ring shows whole */}
      <ScrollArea style={{ flex: 1 }} mx={-12} type="auto" styles={{ viewport: { paddingInline: 12, paddingBlock: 1 } }}>
        {sections.length > 0 && (
          <Stack gap={2} mb={18}>
            {sections.map((item) => (
              <SidebarRow key={item.title} item={item} classNames={row} active={item.type === 'anchor' && isOpen(item.href)} />
            ))}
          </Stack>
        )}
        {groups.length > 0 && (
          <Stack gap={18}>
            {groups.map((group) => (
              <RecentGroup
                key={group.title}
                classes={classes}
                group={group}
                action={(item) => <FavoriteStar favorite={item.starred} name={item.label} onClick={() => toggle(item)} />}
              />
            ))}
          </Stack>
        )}
      </ScrollArea>

      <Stack gap={8} style={{ flexShrink: 0 }}>
        <LearnMore
          position="top"
          target={
            <NavLink component="button" label={t('Learn more')} classNames={row} leftSection={icon(LEARN_MORE_ICON)} rightSection={icon('tabler:chevron-up')} />
          }
        />
        {foot.map((item) =>
          item.status !== undefined && item.type === 'button' ? (
            <UnstyledButton key={item.title} className={classes.card} onClick={item.onClick} disabled={item.disabled}>
              {icon(item.icon, 'md', 'var(--sidebar-accent)')}
              {item.title}
              <Text component="span" className={classes.status}>
                {item.status}
              </Text>
            </UnstyledButton>
          ) : (
            <SidebarRow key={item.title} item={item} classNames={row} />
          ),
        )}
        <Box className={classes.foot}>
          <NavLink component="button" label={t('Settings')} classNames={row} leftSection={icon(SETTINGS_ICON)} onClick={() => openSettings()} />
        </Box>
      </Stack>
    </Stack>
  );
}

/** An entry of the shell's, as a row: a link in this tab, or a button. */
function SidebarRow({ item, classNames, active = false }: { item: SidebarItem; classNames: Record<'root' | 'label' | 'section', string>; active?: boolean }) {
  const shared = { label: item.title, description: item.description, classNames, leftSection: <CustomIconWrapper icon={item.icon} size="sm" />, 'data-tour': `sidebar-${item.title}` };
  return item.type === 'anchor' ? (
    <NavLink {...shared} component={Link} to={item.href} target={item.target} reloadDocument={item.reloadDocument} active={active} aria-current={active ? 'page' : undefined} />
  ) : (
    <NavLink {...shared} component="button" onClick={item.onClick} disabled={item.disabled} />
  );
}

/** The groups of favorites and recent ones, as Settings → Home says. */
function useSidebarGroups(): SidebarGroup[] {
  const { sidebarLists, recentShown } = useHomeSettings();
  const dagboards = useDagboards();
  const bricks = useBricks();
  return sidebarGroups(sidebarLists, recentShown, dagboards, bricks);
}

/** A dagboard's dot, or a Logic or Link Brick's icon, before its name. */
function Mark({ classes, item }: { classes: Classes; item: RecentItem }) {
  if (item.kind === 'dagboards') {
    return <Dot name={item.label} className={classes.dot} />;
  }
  return (
    <Text component="span" aria-hidden className={classes.brickMark}>
      {icon(item.kind === 'links' ? LINK_BRICK_ICON : DAGBOARD_FUNCTION_ICON)}
    </Text>
  );
}

/**
 * A group of favorites and recent ones, with the open one highlighted. Without `empty`, it says
 * nothing when it has none. Each row's `action` shows on hover, or always for a favorite in a
 * `marked` group.
 */
function RecentGroup({ classes, group: { title, items, empty, marked }, action }: {
  classes: Classes;
  group: SidebarGroup;
  action: (item: RecentItem) => ReactNode;
}) {
  const isOpen = useIsOpen();
  return (
    <Box component="section" aria-label={title}>
      <Group justify="space-between" wrap="nowrap" pl={10} pr={4} mb={4} gap={4} mih={22}>
        <Text component="h2" className={classes.label}>
          {title}
        </Text>
      </Group>
      {items?.length === 0 && empty !== undefined && <Text className={classes.empty}>{empty}</Text>}
      <Stack gap={2}>
        {items?.map((item) => {
          const link = (
            <NavLink
              key={item.id}
              component={Link}
              to={item.href}
              label={item.label}
              // The full name, which a long one's row cuts
              title={item.label}
              description={item.source}
              classNames={{
                root: classes.item,
                label: item.kind === 'dagboards' ? classes.itemLabel : classes.brickName,
                description: classes.source,
                section: classes.itemSection,
              }}
              leftSection={<Mark classes={classes} item={item} />}
              active={isOpen(item.href)}
              aria-current={isOpen(item.href) ? 'page' : undefined}
              noWrap
            />
          );
          // Beside the link, not in it, as a button can't be inside a link
          return (
            <Box key={item.id} className={classes.actionRow} data-marked={marked || undefined}>
              {link}
              {action(item)}
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}

/** The sidebar collapsed: a column of icons with tooltips. */
function Rail({ classes }: { classes: Classes }) {
  const openSearch = useOpenSearch();
  const { sidebarSections, sidebarFoot } = useShellSlots();
  const sections = useShownItems(sidebarSections);
  const foot = useShownItems(sidebarFoot);
  const groups = useSidebarGroups();
  const isOpen = useIsOpen();

  return (
    <Stack className={classes.panel} gap={8} align="center" py={14} px={10} data-testid="sidebar-rail">
      <RailHome classes={classes} />
      <RailButton classes={classes} label={t('Expand the sidebar')} icon={icon(EXPAND_ICON, 'md')} onClick={() => setRail(false)} />
      <RailButton classes={classes} label={t('Make')} icon={icon(MAKE_ICON, 'md')} className={classes.railNew} variant="filled" onClick={openMakeDialog} />
      <RailButton classes={classes} label={t('Search')} icon={icon(SEARCH_ICON, 'md')} onClick={openSearch} />
      {sections.map((item) => (
        <RailEntry key={item.title} classes={classes} item={item} active={item.type === 'anchor' && isOpen(item.href)} />
      ))}
      {groups.map((group) => (
        <RailMenu key={group.title} classes={classes} group={group} />
      ))}

      <Box style={{ flex: 1 }} />
      <LearnMore position="right-end" target={<RailButton classes={classes} label={t('Learn more')} icon={icon(LEARN_MORE_ICON, 'md')} />} />
      {foot.map((item) => (
        <RailEntry key={item.title} classes={classes} item={item} color={item.status !== undefined ? 'var(--sidebar-accent)' : undefined} />
      ))}
      <RailButton classes={classes} label={t('Settings')} icon={icon(SETTINGS_ICON, 'md')} onClick={() => openSettings()} />
    </Stack>
  );
}

/**
 * The rail's first: the edition's symbol, from its loader's mark, a link to the home, as the sidebar
 * starts with the wordmark, or the home's icon for an edition with no symbol. Both say the
 * home is the page open, and the rail's shows it selected.
 */
function RailHome({ classes }: { classes: Classes }) {
  const { loaderMark: mark } = useShellSlots();
  const symbol = mark?.symbol;
  return (
    <Tooltip label={t('Home')} position="right">
      <UnstyledButton component={Link} to="/" aria-label={t('Home')} activeOptions={HOME_ACTIVE} className={classes.railHome}>
        {mark === undefined || symbol === undefined ? (
          icon('tabler:home', 'md')
        ) : (
          <svg
            viewBox={`0 0 ${symbol.width} ${symbol.height}`}
            width={28}
            height={28}
            fill="none"
            strokeWidth={mark.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            {symbol.paths.map(({ d, accent }) => (
              <path key={d} d={d} stroke={accent ? 'var(--brand-accent)' : 'var(--brand-ink)'} />
            ))}
          </svg>
        )}
      </UnstyledButton>
    </Tooltip>
  );
}

type RailButtonProps = { classes: Classes; label: string; icon: ReactNode; variant?: 'subtle' | 'filled' } & Omit<
  ComponentPropsWithoutRef<'button'>,
  'children'
>;

/**
 * An icon of the rail, named by its tooltip, `filled` as Make is. A menu's target passes it its ref
 * and handlers.
 */
const RailButton = forwardRef<HTMLButtonElement, RailButtonProps>(function RailButton({ classes, label, icon: shown, variant = 'subtle', ...others }, ref) {
  return (
    <Tooltip label={label} position="right">
      <ActionIcon ref={ref} variant={variant} className={classes.iconButton} aria-label={label} {...others}>
        {shown}
      </ActionIcon>
    </Tooltip>
  );
});

/** An entry of the shell's in the rail: a link in this tab, or a button. */
function RailEntry({ classes, item, active = false, color }: { classes: Classes; item: SidebarItem; active?: boolean; color?: string }) {
  if (item.type === 'button') {
    return <RailButton classes={classes} label={item.title} icon={icon(item.icon, 'md', color)} onClick={item.onClick} disabled={item.disabled} />;
  }
  return (
    <Tooltip label={item.title} position="right">
      <ActionIcon
        component={Link}
        to={item.href}
        target={item.target}
        reloadDocument={item.reloadDocument}
        variant={active ? 'light' : 'subtle'}
        className={classes.iconButton}
        aria-label={item.title}
        aria-current={active ? 'page' : undefined}
      >
        {icon(item.icon, 'md', color)}
      </ActionIcon>
    </Tooltip>
  );
}

/**
 * Each group's icon: the star for Favorites, and its kind's for the others, the plain brick for the
 * bricks of any kind.
 */
const GROUP_ICONS: Record<SidebarGroup['kind'], string> = {
  favorites: FAVORITES_ICON,
  dagboards: DAGBOARDS_ICON,
  bricks: BRICK_ICON,
  links: LINK_BRICK_ICON,
};

/** A group's icon in the rail, in the sidebar's icon colour. */
function railIcon(classes: Classes, kind: SidebarGroup['kind']): ReactNode {
  return (
    <Box component="span" className={classes.groupIcon}>
      {icon(GROUP_ICONS[kind], 'md')}
    </Box>
  );
}

/**
 * A group in the rail: its icon opens a menu that lists it, with a favorite's star where the group
 * lists other ones too.
 */
function RailMenu({ classes, group: { title: label, kind, items, empty, marked } }: { classes: Classes; group: SidebarGroup }) {
  const isOpen = useIsOpen();
  return (
    <Menu position="right-start" shadow="md" withinPortal>
      <Menu.Target>
        <RailButton classes={classes} label={label} icon={railIcon(classes, kind)} />
      </Menu.Target>
      <Menu.Dropdown miw={220} maw={320}>
        <Menu.Label>{label}</Menu.Label>
        {items?.length === 0 && empty !== undefined && (
          <Text size="sm" c="dimmed" px="sm" py={4}>
            {empty}
          </Text>
        )}
        {items?.map((item) => (
          <Menu.Item
            key={item.id}
            component={Link}
            to={item.href}
            leftSection={<Mark classes={classes} item={item} />}
            rightSection={
              marked && item.starred ? (
                <Text component="span" className={classes.menuStar} role="img" aria-label={t('Favorite')}>
                  {icon('tabler:star-filled')}
                </Text>
              ) : undefined
            }
            fw={isOpen(item.href) ? 700 : undefined}
            aria-current={isOpen(item.href) ? 'page' : undefined}
          >
            <Text size="sm" truncate ff={item.kind === 'dagboards' ? undefined : MONO} title={item.label}>
              {item.label}
            </Text>
            {item.source !== undefined && (
              <Text size="xs" c="dimmed" truncate>
                {item.source}
              </Text>
            )}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
