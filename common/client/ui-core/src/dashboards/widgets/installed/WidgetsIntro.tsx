// The Widgets section's intro: where packages are installed from, whether the user chooses the
// sources and publishers, and the sandbox each widget runs in.
import type { AllowedPublishers, PackageSources } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import type { WidgetSourcesWords } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { SectionIntro } from '../../../core/user-settings/SettingsParts.tsx';

/** Whether the backend has a list, and whether the user adds to it or is given it. */
const listKind = (list: PackageSources | AllowedPublishers | undefined) =>
  !list ? 'none' : list.add ? 'add' : 'given';

/**
 * The intro, for the backend's `sources` and `publishers`, in the edition's `words` for the ones
 * the user doesn't choose.
 */
export function WidgetsIntro({
  sources,
  publishers,
  words,
}: {
  sources: PackageSources | undefined;
  publishers: AllowedPublishers | undefined;
  words: WidgetSourcesWords;
}) {
  return (
    <SectionIntro>
      {t(
        'More widgets, installed by package name from {source, select, none {a package registry} add {a package registry you add} other {{sources}}}{publisher, select, none {} add { and a publisher you allow} other { and a publisher {allows}}}.',
        {
          source: listKind(sources),
          sources: words.sources,
          publisher: listKind(publishers),
          allows: words.allows,
        }
      )}{' '}
      {!sources && `${t("This app doesn't offer a package registry yet.")} `}
      {t(
        "Each runs in a sandbox, sees only its own values, and can't reach the workspace's data, the AI key or the network."
      )}
    </SectionIntro>
  );
}
