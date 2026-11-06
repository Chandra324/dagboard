// The brick's language in the code panel's header, where the runtime catalogue has more
// than one: a choice for a new brick, and the language of a saved one.
import { t } from '@microquant/model/core/i18n/locale';
import { Badge, SegmentedControl } from '@mantine/core';

import { languageLabel, type BrickLanguage } from '../brick-language.ts';

export function BrickLanguageField({
  languages,
  language,
  onChange,
}: {
  /** The catalogue's languages, in the order they're offered. */
  languages: BrickLanguage[];
  /** The brick's, if it's known. */
  language: string | undefined;
  /** Picks a new brick's language. Without it, the brick has one already, which the field shows. */
  onChange?: (language: string) => void;
}) {
  if (languages.length < 2 || language === undefined) return null;
  return onChange ? (
    <SegmentedControl
      size="xs"
      aria-label={t('Language')}
      data-testid="brick-language"
      data={languages.map(({ language, label }) => ({
        value: language,
        label,
      }))}
      value={language}
      onChange={onChange}
    />
  ) : (
    <Badge variant="light" data-testid="brick-language">
      {languageLabel(language)}
    </Badge>
  );
}
