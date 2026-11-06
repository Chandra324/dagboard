// The notice when the site's server doesn't send the app's headers: the Pyodide hosts'
// frame then isn't sandboxed, so the window starts no host in it and no brick runs. The window
// shows it once, when it finds the frame readable (src/pyodide-frame.ts), and each brick's run
// details keep their own error. The app's README says how to host it, on Firebase too.
import { t } from '@microquant/model/core/i18n/locale';
import { Anchor, Text } from '@mantine/core';

/** The README's "Hosting it". */
export const HOSTING_DOCS = 'https://github.com/micro-quant/dagboard/blob/main/singleuser/client/app/README.md#hosting-it';

const NOTICE = 'mq-hosting';

/** The notice's text and its link to the hosting docs. */
function HostingMessage() {
  return (
    <Text size="sm">
      {t("This site isn't set up to run bricks: its server doesn't send the headers dagboard.ai needs.")}{' '}
      <Anchor href={HOSTING_DOCS} target="_blank" rel="noreferrer" size="sm">
        {t('How to host it')}
      </Anchor>
    </Text>
  );
}

/** Shows the notice, once however often it's called. */
export async function showHostingNotice(): Promise<void> {
  // As ui-core loads them, lazily
  const { notifications } = await import('@mantine/notifications');
  notifications.hide(NOTICE);
  notifications.show({
    id: NOTICE,
    color: 'red',
    title: t("Bricks can't run on this site"),
    message: <HostingMessage />,
    autoClose: false,
  });
}
