import {
  createContext,
  useContext,
  type ComponentType,
  type ReactNode,
} from 'react';
import type { ComboboxItem, ComboboxItemGroup } from '@mantine/core';
import type { LegalDocument } from '@microquant/contracts/legal';
import type { WidgetRecord } from '@microquant/contracts/widget-packages';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import type { BrandMark } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import type { CustomIconProps } from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import type { Monaco } from '@monaco-editor/react';

import type { DagboardResults } from '../../../dashboards/providers/DagboardProvider/utils/dagboard-results.ts';
import type { CreditsOwner } from '../../ai-assistant/credits/credits.ts';
import type { CategoryWords } from '../../overlays/spotlight/spotlight-categories.ts';
import type { SpotlightSearchType } from '../../overlays/spotlight/spotlight-context.ts';
import type { EditionTips } from '../../tips/tip-sets.ts';
import { hotModuleReplacementWrapper } from '../../utils/hotModuleReplacementWrapper.ts';

interface MenuItemBase {
  title: string;
  icon: CustomIconProps['icon'];
  /** A line under the title, such as what an item needs first. */
  description?: string;
  /** The item's `data-tour` anchor, when it isn't `main-menu-<title>`, such as an item renamed since others pointed at it. */
  tourId?: string;
}

/** The dagboard that the not-found page looked for, as the route named it. */
export interface NotFoundDagboard {
  /** Its bucket, such as `_private`, where the route named one. */
  bucket?: string;
  /** Its name, where the route named one. */
  name?: string;
  /** The scope's private bucket, the user's own. */
  privateBucket: string;
}

interface AnchorMenuItem extends MenuItemBase {
  type: 'anchor';
  href: string;
  target?: string;
  /**
   * Whether the link loads a page the host serves outside the router, such as the single-user app's
   * gallery, which is the dagboard.ai site's.
   */
  reloadDocument?: boolean;
}

export interface ButtonMenuItem extends MenuItemBase {
  type: 'button';
  onClick: () => void;
  disabled: boolean;
}

export type MenuItem = AnchorMenuItem | ButtonMenuItem;

/** An entry that an edition adds to the sidebar, the one menu. */
export type SidebarItem = MenuItem & {
  /** Whether it shows now. It's called on every render of the sidebar. Without it, it always shows. */
  useShown?: () => boolean;
};

/** An entry of the sidebar's foot, which stands out as a card that says its status when it has one. */
export type SidebarFootItem = SidebarItem & {
  /** Such as Set up AI's "Not set up". */
  status?: string;
};

/** A keyboard shortcut, as the shortcuts dialog lists it. */
export interface KeyboardShortcut {
  /** Where it works, such as All. */
  pages: string;
  /** Its keys, as the dialog shows them, such as ⌘ + K. */
  shortcut: string;
  action: string;
  description: string;
}

/**
 * The main menu's own groups, which every edition shows. Workspace has the bundles' entries, so
 * it's left out for a backend without bundles.
 */
export type SharedMenuGroup =
  | 'Dagboards'
  | 'Functions'
  | 'Workspace'
  | 'Help & Settings';

/** The signed-in user, for an edition with a login. */
interface ShellAccount {
  /** The user card at the top of the main menu and the mobile menu. */
  UserCard: ComponentType;
  logout: () => void;
}

/** What the assistant needs before it can answer, such as the user's own AI key, for an edition that asks for it. */
export interface AssistantSetup {
  /** Whether the assistant can take questions. */
  useReady: () => boolean;
  /** What the assistant's panel shows in place of its input until `useReady()` is true. */
  Setup: ComponentType;
  /**
   * The dialog that sets it up, such as Set up AI, which the conversion of code is until `useReady()`
   * is true, then goes on, so no dialog opens another.
   */
  dialog: { title: ReactNode; Form: ComponentType<AssistantSetupFormProps> };
  /**
   * Opens where the AI is set up, such as Settings → AI, when the AI vendor refuses the user's key.
   * Without it, the assistant only says so.
   */
  open?: () => void;
}

/**
 * A way on when the managed AI credits run out, such as buying more: a page it opens,
 * or something it does, such as opening a dialog.
 */
export type AssistantCreditsOffer = { label: string } & (
  | {
      /** The page it opens, as the edition's router takes it. */
      to: string;
    }
  | { onClick: () => void }
);

/** The setup dialog's form, whose two buttons the flow that shows it names. */
export interface AssistantSetupFormProps {
  /** The main button, which sets the assistant up, such as Continue. */
  action: string;
  /** The other button, such as Not now. */
  dismiss: string;
  onDismiss: () => void;
  /** Called once the form has set the assistant up, such as with a new key. */
  onLinked?: () => void;
}

/** A section that an edition adds to the Settings dialog, such as its AI's. */
export interface SettingsSection {
  /** What `openSettings()` takes to open the dialog at it, such as `ai`. */
  id: string;
  /**
   * Other ids that open the dialog at it, scrolled to one of its parts: the element whose id is
   * `settingsPartId()` of the id's value, such as `{ 'ai-clients': 'ai-to-dagboard' }` for an id
   * that once named a section of its own.
   */
  parts?: Readonly<Record<string, string>>;
  label: string;
  icon: string;
  /** The one line under its label in the list, such as which AI is linked. Without it, none. */
  useStatus?: () => string | undefined;
  /**
   * The section, beside the list. `part` is the part asked for, one of `parts`' values, so a section
   * that shows one part at a time can open at it.
   */
  Component: ComponentType<{ part?: string }>;
}

/**
 * A kind of widget package source of the edition's own, beside npm's, such as a catalogue
 * of its own. The Widgets section lists a source of it with no Remove, installs from it with no
 * publisher to allow, and says what it installed by the name asked, which may stand for several
 * packages.
 */
export interface WidgetSourceKind {
  /** What the section calls it, in Sources, the source picker and what an install says, such as "Acme's catalogue". */
  name: string;
  /** What Sources says of it after its host, such as "signed by Acme". */
  detail: string;
  /** Install's help while it's the source picked. */
  help: string;
}

/**
 * The Widgets section's words for a backend whose sources and publishers the user doesn't choose,
 * such as an org's, which its admins choose.
 */
export interface WidgetSourcesWords {
  /** Whose sources a package comes from, in the intro, such as "one of your organization's sources". */
  sources: string;
  /** Who allows the publishers, after "a publisher", such as "your organization allows". */
  allows: string;
  /** What Sources says it lists. */
  sourcesHelp: string;
  /** What Publishers says it lists. */
  publishersHelp: string;
  /** What Install says while there's no source. */
  noSource: string;
  /** What Install says while there's no publisher. */
  noPublisher: string;
}

/** What Remove asks and says for a package that goes with others, which it removes with them. */
export interface WidgetRemoval {
  /** The question, such as "Remove the Acme pack?". */
  title: string;
  text: string;
}

/** The edition's part of the Settings dialog's Widgets section. */
export interface WidgetSourcesSlot {
  /** The edition's own kinds of sources, by kind. A source of another kind than npm's and these is named by its URL. */
  kinds?: Record<string, WidgetSourceKind>;
  /** The words for sources and publishers the user doesn't choose. */
  words?: WidgetSourcesWords;
  /**
   * Why the user can't install a package, or nothing when they can, so the section says so before
   * any download, such as for a member of an org who may not. Without it, the user can.
   */
  useCannotInstall?: () => string | undefined;
  /**
   * For a package that goes with others, which Remove removes with it, what Remove asks and says.
   * Without it, or with nothing for a package, Remove names the package alone.
   */
  removal?: (record: WidgetRecord) => WidgetRemoval | undefined;
}

/** The words of the spotlight, for an edition whose own differ from studio's. */
export interface SearchWords {
  /**
   * A category's name, as its group's title, its New button's label, such as "Dagboards" and "New
   * dagboard", and what it says with nothing in it, over `empty`. Studio's: "Dashboards" and "New
   * Dashboard", "Logic Bricks" and "New Logic Brick", and "Link Bricks", with no New button, and
   * "No Link Bricks yet".
   */
  categories?: Partial<Record<SpotlightSearchType, CategoryWords>>;
  /** What a category with nothing in it says. Studio's: "No results in this category...". */
  empty?: string;
  /** What a category says when nothing in it matches the search. Studio's: as `empty`. */
  noMatch?: string;
  /** The Appearance setting that picks the search's results, in Settings. Studio's: "Spotlight Results". */
  resultsLabel?: string;
}

/** A field that an edition adds to the save forms: a pick among options in groups. */
export interface SavePicker {
  /** The field's label. */
  label: string;
  options: ComboboxItemGroup<ComboboxItem, string>[];
  /**
   * What's wrong with the value picked, if anything, which the brick's save form says under the
   * field. Without it, any value goes.
   */
  isValid?: (value: string | null) => string | undefined;
}

/**
 * The edition's fields of the save forms. Their hooks are called when a form opens, and on each of
 * its renders.
 */
interface SavePickers {
  /**
   * Where a dagboard or a brick is saved: each option's value is `org.bucket`. Without it the forms
   * have no such field, and save to the scope's private bucket.
   */
  useWhere?: () => SavePicker;
  /**
   * What a brick runs in, in the brick editor's save form: each option's value is the runtime's
   * `org.bucket/name`. Without it the form has no such field: a brick keeps its runtime, or gets the
   * first one the runtime catalogue lists.
   */
  useRuntime?: () => SavePicker;
}

/** What a Share dialog shares, and where it's kept: its org and its bucket. */
export interface ShareTarget {
  org: string;
  bucket: string;
  /**
   * The dagboard or brick shared, which the tab names it by, kept in the bucket. Without
   * it, the tab shares the bucket itself, as a space of the dagboard list does.
   */
  item?: {
    kind: 'dagboard' | 'brick';
    title: string;
    /**
     * A dagboard's bricks, by their function ids, which a share with people outside the org lets
     * them run.
     */
    functions?: string[];
  };
}

/** A tab that an edition adds to the Share dialog. */
interface ShareTabSlot {
  /** The tab's label, such as People. */
  label: string;
  /** What the tab shows, for what's shared. */
  Panel: ComponentType<ShareTarget>;
}

/** A grouping of the dagboard list, by a field of each dagboard's, as the Group by picker offers it. */
export interface DagboardGrouping {
  value: keyof DashboardSearchData;
  label: string;
}

/** The welcome's headline and the line under it, such as dagboard.ai's, or an org's. */
export interface HomeHero {
  title: ReactNode;
  subtitle?: ReactNode;
}

/**
 * A link to a page: a route of the router's, or, with `reloadDocument`, a page the host serves outside
 * the router, which the link loads, such as the single-user app's gallery.
 */
export interface PageLink {
  to: string;
  reloadDocument?: boolean;
}

/**
 * The dagboard open on its page, for the edition's items of its ⋯: where it's kept, its tags, and
 * how to drop the page's unsaved changes, for an item that writes the stored dagboard anew.
 */
export interface OpenDagboard {
  org: string;
  bucket: string;
  id: string;
  tags: readonly string[];
  /** Puts the page back to the stored dagboard as it read it, without its unsaved changes. */
  discardChanges: () => void;
}

/** The edition's samples on the home, such as the single-user app's. */
export interface HomeSamples {
  /** The page of all the samples, which the row's All samples, the welcome's See all and the prompt's Link AI open. */
  gallery: PageLink;
  /** How many samples the gallery has, which the welcome's See all says. */
  useCount: () => number;
  /** The welcome's one row of samples to open. */
  Cards: ComponentType;
  /** The home's row's chips, one for each sample, which opens it, once the workspace has a dagboard. */
  Chips: ComponentType;
  /**
   * The samples of the sources the user added, a row of each source's under the home's row and the
   * welcome's, since the gallery has only the edition's own. Without it, none.
   */
  Sources?: ComponentType;
}

/** The edition's part of the shared shell's home. */
export interface HomeSlot {
  /** Without it, the welcome's headline is the shell's own, with no line under it. */
  hero?: HomeHero;
  /** Without them, the home has no samples' row, and the welcome no samples. */
  samples?: HomeSamples;
  /**
   * A line under the welcome's headline, such as the single-user app's offer of the browser's
   * language. It takes no room, so the welcome doesn't move as it shows.
   */
  HeroNote?: ComponentType;
  /**
   * Called once the home shows what it loaded, the welcome or the dagboards, which `welcome` says,
   * before the browser paints it, such as for the edition to take over from a copy of the home that
   * showed first.
   */
  shown?: (welcome: boolean) => void;
}

/**
 * The events that the shared app shell counts, each with its props: the edition's analytics
 * name them so.
 */
export interface ShellEvents {
  /** The prompt's Go, which asks the assistant to build a dagboard. */
  'Prompt sent': Record<string, never>;
  /** An AI set up in Settings → AI or its dialog, by the provider's name, or `credits`. */
  'AI linked': { provider: string };
}

/**
 * A page of the edition's that Learn more lists after Docs, such as the single-user app's Pro &
 * Enterprise.
 */
interface LearnMorePage {
  title: string;
  icon: string;
  /** Its route. */
  to: string;
  /** What the badge on its right says, such as Upcoming. */
  badge?: string;
}

/** A link out that Learn more lists after Show tips again, such as Discord, which opens in a new tab. */
interface LearnMoreLink {
  title: string;
  icon: string;
  href: string;
}

/** What the edition adds to the shared shell's Learn more and its pages. */
export interface LearnMoreSlot {
  /** Its own pages, after Docs. */
  pages?: LearnMorePage[];
  /** Its links out, after Show tips again. */
  links?: LearnMoreLink[];
  /**
   * microQuant's legal documents for the edition (`legalDocuments` of `@microquant/contracts/legal`),
   * each a page at `legalPage(path)`, in About's order. Learn more lists the Terms of Service and the
   * Privacy Policy among them. Without them, there are no legal pages.
   */
  legal?: readonly LegalDocument[];
  /** What About says of where the edition runs, after what it builds. */
  about?: string;
}

/** A page of the edition's docs, at /docs/<path>, with the line that describes it. */
export interface DocPage {
  path: string;
  title: string;
  description: string;
}

/** An <h2> or <h3> heading of a docs page, with the id that links to it. */
export interface DocHeading {
  depth: number;
  text: string;
  id: string;
}

/**
 * A docs page as the edition renders it: its title, its headings, and its HTML, with no title, whose
 * links are placed in the app (`data-to`) or name what it opens (`data-action`).
 */
export interface RenderedDoc {
  title: string;
  headings: DocHeading[];
  html: string;
}

/** The edition's docs, which Learn more's Docs opens at /docs, and Search finds. */
export interface DocsSlot {
  /** The first page, at /docs, which lists the others. */
  home: DocPage;
  /** The others, in their menu's order. */
  pages: readonly DocPage[];
  /** Loads a page, when it opens. Without it, the docs are the host's pages (`sitePages`). */
  load?: (page: DocPage) => Promise<RenderedDoc>;
  /** Loads every page's headings, by its path, once the user types in Search. */
  loadHeadings: () => Promise<Record<string, DocHeading[]>>;
}

/**
 * The paths of the edition's docs and legal pages when the host serves them outside the router, such
 * as the single-user app's, which are the dagboard.ai site's. A link to one loads it.
 */
export interface SitePages {
  /** The path of the docs' page at `page`, or of their first page without it. */
  docs: (page?: string) => string;
  /** The path of the legal document at `path`. */
  legal: (path: string) => string;
}

/**
 * The edition's parts of the shared shell: the header's menus and the side panels. The shell leaves out
 * what isn't supplied. Its hooks are called on every render of the part that shows them, so an edition
 * supplies one fixed value at the root, as it supplies its Scope and Backend.
 */
export interface ShellSlots {
  /**
   * What the sidebar's Make dialog offers beside its choices, such as the conversion of a notebook
   * or code.
   */
  sidebarNew?: SidebarItem[];
  /** The sidebar's entries above its recent dagboards and bricks, such as the samples. */
  sidebarSections?: SidebarItem[];
  /** The entries at the sidebar's foot, between Learn more and Settings, such as Set up AI. */
  sidebarFoot?: SidebarFootItem[];
  /**
   * The edition's part of the shared shell's home: the welcome's headline, and its samples.
   * Without it, the home has the shell's own headline, and no samples.
   */
  home?: HomeSlot;
  /**
   * The keyboard shortcuts that the shortcuts dialog lists, the only place that shows them,
   * with the dialog's PAGE_SHORTCUTS. Without them, studio's: ⌘ + K opens the spotlight.
   */
  shortcuts?: KeyboardShortcut[];
  /** The user card and logout, in the main menu and the mobile menu. */
  account?: ShellAccount;
  /**
   * Whether the appearance panel's fields can be edited. Without it they're read-only, and the
   * Settings dialog's Appearance has no button that opens the panel.
   */
  useCanEditAppearance?: () => boolean;
  /**
   * The edition's sections of the Settings dialog, first in its list, in this order. The shared
   * ones follow: Data, Appearance and Logic Bricks. Without them it has only the shared ones.
   */
  settingsSections?: SettingsSection[];
  /** The edition's fields of the save forms. Without them, the forms have none. */
  savePickers?: SavePickers;
  /**
   * The edition's part of the Settings dialog's Widgets section: its own kinds of sources, its words
   * for sources the user doesn't choose, and why the user can't install. Without it, the
   * section's own.
   */
  widgetSources?: WidgetSourcesSlot;
  /**
   * Whether the Settings dialog has the Widgets section, for a backend that installs widget
   * packages. Without it, it has. The installed packages are drawn either way.
   */
  widgetsSettings?: boolean;
  /** The spotlight's words. Without them, studio's. */
  searchWords?: SearchWords;
  /**
   * The edition's actions at the top of the spotlight, which show while the search matches their
   * title, such as the single-user app's Make…. Without them, it has none. With one that
   * isn't disabled, it's how the user creates, so the categories have no New buttons.
   */
  spotlightActions?: ButtonMenuItem[];
  /**
   * The edition's own results of the spotlight's search, after the categories, such as the
   * single-user app's docs pages. It's given the search text, and shows while no category
   * is chosen. Without it, there are none.
   */
  SpotlightResults?: ComponentType<{ query: string }>;
  /**
   * Makes a Link Brick, which the Link Brick picker offers, such as the single-user app's
   * Make dialog on Link Brick. Without it, the offer opens a new brick's page, started from
   * the Link Brick template.
   */
  makeLinkBrick?: () => void;
  /**
   * Counts one of the shell's events in the edition's analytics, such as the single-user app's
   * Plausible. Without it, nothing is counted.
   */
  track?: <E extends keyof ShellEvents>(name: E, props: ShellEvents[E]) => void;
  /** What the assistant needs before it can answer. Without it the assistant's panel always takes questions. */
  assistantSetup?: AssistantSetup;
  /**
   * What the assistant's panel offers when the org's managed AI credits run out, to the users who
   * may take it, such as buying credits and setting the org's own AI engine. Without
   * it, or with none for the user, the panel tells them to ask an admin of the org.
   */
  useAssistantCreditsOffers?: () => AssistantCreditsOffer[];
  /**
   * What the panel says under those offers, such as the documents a purchase agrees to.
   * Without it, nothing.
   */
  AssistantCreditsNote?: ComponentType;
  /**
   * Whose managed AI credits the panel says they are: the org's, by default, or the user's own, in
   * an edition where each user has their own.
   */
  assistantCreditsOwner?: CreditsOwner;
  /**
   * Whether the app offers its own assistant: the header's button, Explain this dagboard in the
   * menu, and the tip that offers it. Without it, it does. An edition shown in an AI client's frame,
   * where the client is the assistant, sets it false.
   */
  assistant?: boolean;
  /**
   * Whether a dagboard's page has the toolbar: the way home and the dagboard's name, the
   * run status, and Edit, Graph, PDF, Share and Full screen, whose full view shows the
   * bricks' slots that the runtime graph leaves out. Without it the page has none, the graph always
   * shows the slots, and the menus lead to edit mode and the report.
   */
  dagboardToolbar?: boolean;
  /**
   * Whether a dagboard's widgets are one card each, as dagboard.ai's canvas draws them: a
   * panel is no box of its own, only its title, on the left, above its widgets; each widget's card
   * has its title on the left and rounder corners, and says in its corner which brick it waits on
   * while that brick runs; and the inputs are in a card of their own. Without it a panel is a
   * bordered card around its widgets' cards, whose titles are centred.
   */
  dagboardCards?: boolean;
  /**
   * The edition's items of the toolbar's ⋯ for the open dagboard, after Duplicate dagboard, such as
   * the single-user app's Start over for a sample. It's called on every render of the ⋯,
   * with the dagboard once it's saved, else undefined. Without it, there are none.
   */
  useDagboardItems?: (dagboard: OpenDagboard | undefined) => ButtonMenuItem[];
  /**
   * The edition's own groupings of the dagboard list, such as by org, which the Group by picker offers
   * before Bucket. Without it, the list groups by bucket alone.
   */
  useDagboardGroupings?: () => DagboardGrouping[];
  /**
   * The edition's reasons that the page of a dagboard not found lists for the dagboard it looked
   * for, such as missing permissions or the wrong bucket in studio's orgs. Without them,
   * it lists the shared ones alone, which name no bucket.
   */
  dagboardNotFoundReasons?: (dagboard: NotFoundDagboard) => string[];
  /**
   * Results on demand, for an edition whose backend keeps the computations it runs: a
   * dagboard's computes ask only for the nodes the view shows. Without it, they answer every node.
   */
  dagboardResults?: DagboardResults;
  /**
   * The edition's part of the first-use tips: which edition it is, and the tips it adds. Without
   * it, only the tips for every edition show.
   */
  tips?: EditionTips;
  /** The app's version, which the About dialog shows. */
  version?: string;
  /**
   * The URL of the third-party licences the app ships, which the About dialog links. Without it
   * About has no link.
   */
  licenses?: string;
  /**
   * The edition's part of the shared shell's Learn more: its pages, its links out, its legal
   * documents and what About says of it. Without it, Learn more has the shell's own items only.
   */
  learnMore?: LearnMoreSlot;
  /** The edition's docs. Without them, Learn more has no Docs, and Search finds none. */
  docs?: DocsSlot;
  /**
   * Where the host serves the edition's docs and legal pages, outside the router. Without it,
   * they're the shell's routes (`shellRoutes`), as studio's are.
   */
  sitePages?: SitePages;
  /**
   * Loads Monaco for the brick editor and the CSS editor. It's called once, when the first of them
   * opens. Without it they load Monaco from jsDelivr.
   */
  loadMonaco?: () => Promise<Monaco>;
  /**
   * The icons that match the dagboard icon picker's query, as `prefix:name`. Without it the picker
   * searches Iconify's API.
   */
  searchIcons?: (query: string) => Promise<string[]>;
  /**
   * The edition's wordmark for the branded loader, which the pending screens draw, taking
   * over the page's splash when it still shows. Without it they draw the bars, as studio's do.
   */
  loaderMark?: BrandMark;
  /**
   * The edition's tab of the Share dialog, first of its tabs, for what's kept where it's given, such
   * as studio's People. Without it the dialog has no such tab. A brick's page and the
   * dagboard list's spaces share through it too, with a Share of their own that opens it alone.
   * 
   */
  shareTab?: ShareTabSlot;
  /**
   * The URL of outside widgets' frame: `FRAME_FILE` of `@microquant/widget-sdk` at the
   * edition's base, which it serves with `FRAME_POLICY`. Without it, outside widgets don't run.
   */
  widgetFrame?: string;
}

const ShellSlotsContext = hotModuleReplacementWrapper(
  '__SHELL_SLOTS_CONTEXT__',
  createContext<ShellSlots | null>(null)
);

/** Provides the slots that `useShellSlots()` returns to the tree below it. */
export function ShellSlotsProvider({
  slots,
  children,
}: {
  slots: ShellSlots;
  children: ReactNode;
}) {
  return (
    <ShellSlotsContext.Provider value={slots}>
      {children}
    </ShellSlotsContext.Provider>
  );
}

export function useShellSlots(): ShellSlots {
  const slots = useContext(ShellSlotsContext);
  if (!slots) throw new Error('Missing ShellSlotsProvider in the tree');
  return slots;
}

/**
 * The slots, or none outside a `ShellSlotsProvider`: for the parts that also render without the shell,
 * as the brick editor does in studio's function page test.
 */
export function useShellSlotsIfAny(): ShellSlots {
  return useContext(ShellSlotsContext) ?? NO_SLOTS;
}

const NO_SLOTS: ShellSlots = {};
