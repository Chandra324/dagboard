// The Link tab's views for a folder in a cloud drive: the link that names it by the drive's id,
// and, for the subscriber's dagboard.ai account, which no one else opens, no link at all.
import { Anchor, Stack } from '@mantine/core';
import type { CloudDriveId, DagboardShare } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';

import { PlaceRow } from '../../../core/bundles/ShareParts.tsx';
import { DRIVE_NAMES } from '../../../core/bundles/sources/sources.ts';
import { driveLink } from '../share.ts';
import { LinkField } from './LinkParts.tsx';
import { useShareViaGit } from './useShareViaGit.ts';

/**
 * In a folder in a cloud drive: its link, which opens it for the people the folder is shared with
 * there, once they sign in.
 */
export function DriveLink({
  share,
  dagboard,
}: {
  share: Extract<DagboardShare, { where: 'drive' }> & { drive: CloudDriveId };
  dagboard: string;
}) {
  const drive = DRIVE_NAMES[share.drive];
  return (
    <Stack gap="md">
      <PlaceRow
        icon="tabler:cloud"
        place={t('{folder} in {drive}', { folder: share.folder, drive })}
        line={t(
          'Its link opens it for people you share the folder with in {drive}, once they sign in.',
          { drive }
        )}
      />
      <LinkField link={driveLink(share.drive, share.id, dagboard)} />
    </Stack>
  );
}

/**
 * In a folder in the subscriber's account, which only they open: no link, and Share via git to
 * share it.
 */
export function InAccount({
  folder,
  dagboard,
  onClose,
}: {
  folder: string;
  dagboard: string;
  onClose: () => void;
}) {
  const shareViaGit = useShareViaGit(onClose);
  const line = tNodes('Only you can open it. To share {name}, use {link}.', {
    name: dagboard,
    link: (
      <Anchor component="button" fz="inherit" onClick={shareViaGit}>
        {t('Share via git')}
      </Anchor>
    ),
  });
  return (
    <PlaceRow
      icon="tabler:lock"
      place={t('{folder} in your dagboard.ai account', { folder })}
      line={line}
      testId="share-in-account"
    />
  );
}
