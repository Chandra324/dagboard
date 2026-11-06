import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { localeChoice, subscribeLocale, t, type LocaleChoice } from '@microquant/model/core/i18n/locale';

/** The user's language, formats and time zone, rendering the component again when they change. */
export function useLocaleChoice(): LocaleChoice {
  return useSyncExternalStore(subscribeLocale, localeChoice, localeChoice);
}

/** `t`, rendering the component again when the language changes, so its text follows. */
export function useT(): typeof t {
  useLocaleChoice();
  return t;
}

/**
 * `message` in the chosen language, as `t` gives it, with React nodes, such as links, in its
 * placeholders, such as a link as Built from {repository}'s `repository`. The catalog check reads
 * its messages as it reads t's.
 */
export function tNodes(message: string, nodes: Record<string, ReactNode>): ReactNode[] {
  const markers = Object.fromEntries(Object.keys(nodes).map((name) => [name, `\uE000${name}\uE000`]));
  return t(message, markers)
    .split(/\uE000([^\uE000]*)\uE000/)
    .map((part, index) => (index % 2 === 0 ? part : createElement(Fragment, { key: index }, nodes[part])));
}
