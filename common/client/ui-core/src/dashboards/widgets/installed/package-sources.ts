// What the Widgets section says of the sources packages come from: their names, the one a
// package installs from, and whether an installed package came from npm's public registry.
import type {
  InstalledWidget,
  ListedPackageSource,
} from '@microquant/api-core';
import { NPM_REGISTRY } from '@microquant/contracts/widget-packages';
import { t } from '@microquant/model/core/i18n/locale';

import type { WidgetSourceKind } from '../../../core/layouts/main-layout/ShellSlots.tsx';

/** The edition's own kinds of sources, by kind. */
export type SourceKinds = Record<string, WidgetSourceKind>;

/** What the user reads of a source: npm's, or one of the edition's own `kinds`, else its URL. */
export const sourceName = (
  { kind, url }: ListedPackageSource,
  kinds: SourceKinds
) =>
  kind === 'npm'
    ? url === NPM_REGISTRY
      ? t("npm's public registry")
      : url
    : (kinds[kind]?.name ?? url);

/**
 * What an install says it installed from: one of the edition's own `kinds` by its name, npm's
 * public registry as npm, else the source's host.
 */
export const installedFromName = (
  from: ListedPackageSource,
  kinds: SourceKinds
) =>
  from.kind !== 'npm' && kinds[from.kind]
    ? kinds[from.kind]!.name
    : from.url === NPM_REGISTRY
      ? 'npm'
      : new URL(from.url).host;

/** The source a package comes from: the one picked, else npm's public registry, else the first. */
export const installSource = (
  sources: ListedPackageSource[] | undefined,
  picked: string | undefined
) =>
  sources?.find(({ url }) => url === picked) ??
  sources?.find(({ url }) => url === NPM_REGISTRY) ??
  sources?.[0];

/**
 * Whether a package was downloaded from npm's public registry: its record names it there, such as
 * `registry.npmjs.org/@acme/candlestick`.
 */
export const fromNpm = ({ source, own }: InstalledWidget['record']) =>
  own !== true && source.startsWith(`${new URL(NPM_REGISTRY).host}/`);
