// The first welcome's quiet offer of the browser's language: when the browser
// prefers a language the app has, before English, and the visitor hasn't chosen one, one line under
// the welcome's headline says so, in that language, with "Use …", which chooses it, and ×, which
// keeps English. Either answer is kept per device, and the line never shows there again. It shows
// only on the first visit, whose home hasn't shown dagboards (prerendered-home.ts), and not in an AI
// client's frame. It waits for its language's catalog, and the welcome gives it room that's already
// there, so nothing moves as it shows.
import { useEffect, useState } from 'react';
import { Anchor, CloseButton, Group, Text } from '@mantine/core';
import { appLanguages, chooseLocale, languageName, localeChoice, translatorIn } from '@microquant/model/core/i18n/locale';
import { FOREIGN_PAGE } from '../app-origin.ts';
import { LOCALE_KEY } from '../locale-key.ts';
import { PRERENDERED_HOME_KEY } from '../prerendered-home.ts';

/** A `t` in the offered language. */
type Translator = Awaited<ReturnType<typeof translatorIn>>;

/** What the app keeps in localStorage once the visitor has answered the offer. */
export const LANGUAGE_OFFER_KEY = 'dagboard-language-offer';

/**
 * The language to offer: the first of the browser's `preferred` that is English or one of the app's
 * `offered`, unless it's English, or the visitor has chosen a language, answered the offer, or seen
 * dagboards on the home.
 */
export function offeredLanguage(preferred: readonly string[], offered: readonly string[], storage: () => Storage = () => localStorage): string | undefined {
  try {
    const kept = storage();
    if (kept.getItem(LOCALE_KEY) !== null || kept.getItem(LANGUAGE_OFFER_KEY) !== null || kept.getItem(PRERENDERED_HOME_KEY) === 'off') return undefined;
  } catch {
    // Without storage, an answer couldn't be kept
    return undefined;
  }
  for (const tag of preferred) {
    let language: string;
    try {
      language = new Intl.Locale(tag).language;
    } catch {
      continue;
    }
    if (language === 'en') return undefined;
    if (offered.includes(language)) return language;
  }
  return undefined;
}

/** Keeps that the visitor answered the offer. */
function answer(): void {
  try {
    localStorage.setItem(LANGUAGE_OFFER_KEY, 'answered');
  } catch {
    // Not kept, where the browser keeps nothing
  }
}

export function LanguageOffer() {
  const [language] = useState(() => (FOREIGN_PAGE ? undefined : offeredLanguage(navigator.languages, appLanguages())));
  const [translator, setTranslator] = useState<{ t: Translator }>();
  const [answered, setAnswered] = useState(false);
  useEffect(() => {
    if (language !== undefined) void translatorIn(language).then((t) => setTranslator({ t }));
  }, [language]);
  if (language === undefined || translator === undefined || answered) return null;
  return <Offer language={language} t={translator.t} done={() => setAnswered(true)} />;
}

/** The line, in `language`, whose `t` it is. */
function Offer({ language, t, done }: { language: string; t: Translator; done: () => void }) {
  const name = languageName(language);
  const use = () => {
    answer();
    done();
    void chooseLocale({ ...localeChoice(), language });
  };
  const keepEnglish = () => {
    answer();
    done();
  };
  return (
    <Group gap={6} justify="center" wrap="nowrap" lang={language} data-testid="language-offer">
      {/* Where it would be cut, as on a phone, Use names the language alone */}
      <Text size="sm" c="dimmed" visibleFrom="xs">
        {t('dagboard.ai is also in {language}.', { language: name })}
      </Text>
      <Anchor component="button" type="button" size="sm" fw={600} style={{ flexShrink: 0 }} onClick={use}>
        {t('Use {language}', { language: name })}
      </Anchor>
      <Text size="sm" c="dimmed" aria-hidden>
        ·
      </Text>
      <CloseButton size="sm" aria-label={t('Keep English')} onClick={keepEnglish} />
    </Group>
  );
}
