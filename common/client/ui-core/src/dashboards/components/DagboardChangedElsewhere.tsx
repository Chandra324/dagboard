// An open dagboard whose stored one changes under the page, as the assistant saves it, a
// sync brings it in from a folder, a drive or a repo, or another tab saves it. The page shows the
// stored dagboard as it was read until the stored one changes. Then, with no unsaved changes, or
// when the page saved it, it follows. Under unsaved changes it keeps them, and this banner over it
// says so, until the user loads the stored dagboard, or keeps the changes, which saving then writes
// over it. A save in place checks the stored version first, so it never writes over a change it
// wasn't told of (useDashboardSaver).
import { useEffect, useState } from 'react';
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import type { LoadedDagboard } from '../hooks/useDashboard.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

/** Whether `loaded` is another stored dagboard than `shown`, rather than the same one read again. */
function changedFrom(
  shown: LoadedDagboard | undefined,
  loaded: LoadedDagboard | undefined
): boolean {
  if (shown === undefined || loaded === undefined) return false;
  if (
    loaded.dashboard === shown.dashboard &&
    loaded.searchMetadata === shown.searchMetadata
  ) {
    return false;
  }
  return loaded.version === undefined || loaded.version !== shown.version;
}

/**
 * Follows the stored dagboard `loaded` with `onFollow` when the page shows another, `shown`, and
 * has no unsaved changes, or saved it itself, and shows the banner when it has some.
 */
export function DagboardChangedElsewhere({
  shown,
  loaded,
  onFollow,
}: {
  shown: LoadedDagboard | undefined;
  loaded: LoadedDagboard | undefined;
  onFollow: (loaded: LoadedDagboard) => void;
}) {
  const isDirty = useDagboardContext((s) => s.isDirty);
  const keepEditsOver = useDagboardContext((s) => s.keepEditsOver);
  // The stored dagboard the user kept their changes over
  const [kept, setKept] = useState<LoadedDagboard>();
  const changed = changedFrom(shown, loaded);
  const follows = changed && (loaded!.savedHere === true || !isDirty);

  // This is needed to show the stored dagboard once it changes, which the page reads anew as the
  // assistant, a sync or another tab saves it, unless that would drop unsaved changes
  useEffect(() => {
    if (follows) onFollow(loaded!);
  }, [follows, loaded, onFollow]);

  if (!changed || follows || kept === loaded) return null;
  return (
    <Alert
      color="yellow"
      radius={0}
      title={t('This dagboard changed elsewhere')}
      data-testid="dagboard-changed-elsewhere"
      className="display-none-during-browser-print"
    >
      <Stack gap="xs">
        <Text size="sm">
          {t(
            'It was saved again, by the assistant, in its folder or in another tab, while you have unsaved changes here. Load the saved dagboard, or keep your changes, which saving writes over it.'
          )}
        </Text>
        <Group gap="sm">
          <Button
            size="xs"
            onClick={() => onFollow(loaded!)}
            data-testid="load-saved-dagboard"
          >
            {t('Load the saved dagboard')}
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={() => {
              keepEditsOver(loaded!.version);
              setKept(loaded);
            }}
            data-testid="keep-dagboard-edits"
          >
            {t('Keep my edits')}
          </Button>
        </Group>
      </Stack>
    </Alert>
  );
}
