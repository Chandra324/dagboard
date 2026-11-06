// ECharts' locales for the app's languages: its month and weekday names, which time axes
// write, and the words of its own text, such as a chart's description for screen readers. ECharts
// has only English and Chinese built in, so the others register here. A language ECharts has no
// locale for, and the pseudo-locale, are English.
import { PSEUDO_LOCALE } from '@microquant/model/core/i18n/locale';
import { registerLocale } from 'echarts/core';
// ECharts keeps these locales' types apart from them, in types/src/i18n, where no import finds them
// @ts-expect-error -- untyped, a LocaleOption
import de from 'echarts/lib/i18n/langDE.js';
// @ts-expect-error -- untyped, a LocaleOption
import es from 'echarts/lib/i18n/langES.js';
// @ts-expect-error -- untyped, a LocaleOption
import fr from 'echarts/lib/i18n/langFR.js';
// @ts-expect-error -- untyped, a LocaleOption
import it from 'echarts/lib/i18n/langIT.js';
// @ts-expect-error -- untyped, a LocaleOption
import pt from 'echarts/lib/i18n/langPT-br.js';

// The app's languages and their ECharts locales' names
const LOCALES = new Map([
  ['de', 'DE'],
  ['es', 'ES'],
  ['fr', 'FR'],
  ['it', 'IT'],
  ['pt', 'PT-br'],
]);
type LocaleOption = Parameters<typeof registerLocale>[1];
registerLocale('DE', de as LocaleOption);
registerLocale('ES', es as LocaleOption);
registerLocale('FR', fr as LocaleOption);
registerLocale('IT', it as LocaleOption);
registerLocale('PT-br', pt as LocaleOption);

/** The name of ECharts' locale for `language`, the app's, such as `DE` for `de`, or `EN`. */
export function echartsLocale(language: string): string {
  if (language === PSEUDO_LOCALE) return 'EN';
  return LOCALES.get(language.split('-')[0]!) ?? 'EN';
}
