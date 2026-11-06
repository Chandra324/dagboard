// The edition's part of the Widgets section, from its shell slot: its own kinds of sources, which
// need no publisher, its words for sources and publishers the user doesn't choose, why the user
// can't install, and what Remove says of a package that goes with others. Where the slot gives
// none, the section's own.
import { t } from '@microquant/model/core/i18n/locale';

import {
  useShellSlotsIfAny,
  type WidgetSourceKind,
  type WidgetSourcesWords,
} from '../../../core/layouts/main-layout/ShellSlots.tsx';

/** No kinds of sources of the edition's own, when its shell slot names none. */
const KINDS: Record<string, WidgetSourceKind> = {};

/** The words for sources and publishers the user doesn't choose, when the edition's shell slot gives none. */
const WORDS: WidgetSourcesWords = {
  get sources() {
    return t("one of this app's package registries");
  },
  get allows() {
    return t('this app allows');
  },
  get sourcesHelp() {
    return t(
      "Where packages may be downloaded from, which you can't change here. A package installed from one is pinned by its SHA-256."
    );
  },
  get publishersHelp() {
    return t(
      "The npm scopes and npm users that packages may come from, which can't be changed here."
    );
  },
  get noSource() {
    return t(
      'There is no package registry yet, and the app downloads nothing until there is.'
    );
  },
  get noPublisher() {
    return t(
      'No publisher allowed yet. Packages install only from an allowed one.'
    );
  },
};

const useCanInstall = () => undefined;
const noRemoval = () => undefined;

/**
 * The edition's part of the section, from its shell slot, with the section's own where the
 * slot gives none.
 */
export function useWidgetSources() {
  const { widgetSources } = useShellSlotsIfAny();
  return {
    kinds: widgetSources?.kinds ?? KINDS,
    words: widgetSources?.words ?? WORDS,
    useCannotInstall: widgetSources?.useCannotInstall ?? useCanInstall,
    removal: widgetSources?.removal ?? noRemoval,
  };
}
