// A git library's moves on the dagboard as a whole, which the libraries banner opens: an
// upgrade, or Move them all to…, also aligns the bricks at the library's other versions
// unless unticked, as Replace brick… moves them from one of its bricks.
import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { Button, Group, Stack, Text } from '@mantine/core';
import type { Wiring } from '@microquant/model/dashboards/utils/slot-mapping';

import { useGitVersions } from '../../../../core/sources/git-versions-query.ts';
import {
  gitVersionOptions,
  libraryNodes,
  versionsInUse,
} from './git-versions.ts';
import type { VersionMove } from './GitVersionMove.tsx';
import { LibraryMoves } from './LibraryMoves.tsx';
import { MoveFlow } from './MoveFlow.tsx';
import type { OnReplace } from './mapping/SlotMapper.tsx';
import { versionMove, versionsStatus } from './version-move.ts';

interface LibraryVersionsDialogProps {
  /** The git library, `<host>/<owner>/<repo>`. */
  repo: string;
  /** The dagboard as it was when the dialog opened. */
  wiring: Wiring;
  /** A version the dagboard uses, by its commit, to align the library's bricks on at once. */
  align?: string;
  onReplace: OnReplace;
  onCancel: () => void;
}

/**
 * A git library's bricks in the dagboard as a whole, from the libraries banner: aligned on
 * a version it uses, with no review, or moved to another version, as Replace brick… moves them.
 */
export function LibraryVersionsDialog({
  repo,
  wiring,
  align,
  onReplace,
  onCancel,
}: LibraryVersionsDialogProps) {
  const library = useGitVersions(repo);
  const versions = library.data;
  const inUse = versions
    ? versionsInUse(
        libraryNodes(wiring.nodesById, repo, versions.local),
        versions
      )
    : [];
  const alignMove = (commit: string): VersionMove | undefined => {
    const version = inUse.find((v) => v.commit === commit);
    return version === undefined
      ? undefined
      : versionMove(
          version.nodes[0]!.git,
          versions!,
          version,
          wiring,
          inUse.flatMap(({ nodes }) => nodes.map(({ nodeId }) => nodeId)),
          true
        );
  };
  const [picked, setMove] = useState<VersionMove>();
  // Aligning starts the move as soon as the library's versions are read
  const move =
    picked ??
    (align === undefined || versions === undefined
      ? undefined
      : alignMove(align));
  if (move !== undefined) {
    return (
      <MoveFlow
        move={move}
        wiring={wiring}
        onReplace={onReplace}
        onBack={align === undefined ? () => setMove(undefined) : onCancel}
        onCancel={onCancel}
      />
    );
  }
  // The library's newest version the dagboard uses stands for it
  const git = inUse[0]?.nodes[0]?.git;
  return (
    <Stack data-testid="library-versions">
      {versionsStatus(library, '').map((status) => (
        <Text key={status} size="sm" c="dimmed">
          {status}
        </Text>
      ))}
      {versions && git && (
        <LibraryMoves
          git={git}
          versions={versions}
          options={gitVersionOptions(git.path, git.commit, versions)}
          wiring={wiring}
          onMove={setMove}
          moveTo={(option, nodeIds) =>
            setMove(versionMove(git, versions, option, wiring, nodeIds))
          }
        />
      )}
      <Group justify="flex-end">
        <Button variant="default" onClick={onCancel}>
          {t('Cancel')}
        </Button>
      </Group>
    </Stack>
  );
}
