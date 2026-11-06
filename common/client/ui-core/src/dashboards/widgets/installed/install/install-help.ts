// Install from npm's help, for the source a package comes from.
import type { ListedPackageSource } from '@microquant/api-core';
import { NPM_REGISTRY } from '@microquant/contracts/widget-packages';
import { t } from '@microquant/model/core/i18n/locale';

import type { SourceKinds } from '../package-sources.ts';

/**
 * Install from npm's help, for the source a package comes from, with who allows its publisher, for
 * a backend that keeps publishers: npm's public registry, which asks provenance of a package
 * then, or an org's own registry, which asks it only where the registry serves one. A
 * source of the edition's own `kinds` has its own.
 */
export function installHelp(
  from: ListedPackageSource | undefined,
  kinds: SourceKinds,
  allows: string | undefined
): string {
  if (from !== undefined && from.kind !== 'npm' && kinds[from.kind]) {
    return kinds[from.kind]!.help;
  }
  const npm = from === undefined || from.url === NPM_REGISTRY;
  const registry = npm ? 'npm' : new URL(from.url).host;
  const needs =
    allows === undefined
      ? ''
      : npm
        ? ` ${t('It must come from a publisher {allows}, with provenance.', { allows })}`
        : ` ${t('It must come from a publisher {allows}, with provenance where {registry} serves it.', { allows, registry })}`;
  return `${t('A package name, optionally with a version, such as @acme/candlestick@1.2.0, from {registry}.', { registry })}${needs} ${t("It's checked against the registry's SHA-512 and kept with the workspace, so dagboards open offline.")}`;
}
