import { formatList, t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { Button, Checkbox, Group, List, Select, Stack, Text } from '@mantine/core';
import type { GitReference, GitVersions } from '@microquant/contracts/sources';
import type { Wiring } from '@microquant/model/dashboards/utils/slot-mapping';

import {
  libraryNodes,
  tagAt,
  versionName,
  versionsInUse,
  type GitVersionOption,
} from './git-versions.ts';
import type { VersionMove } from './GitVersionMove.tsx';
import { versionMove } from './version-move.ts';

// "Move them all to"'s list, as wide as its longest version up to this
const MOVE_LIST_WIDTH = 'min(480px, 90vw)';

interface LibraryMovesProps {
  git: GitReference;
  versions: GitVersions;
  options: GitVersionOption[];
  wiring: Wiring;
  onMove: (move: VersionMove) => void;
  moveTo: (option: GitVersionOption, nodeIds: number[]) => void;
}

/**
 * For a git brick, its library's other bricks in the dagboard: align them all on this
 * one's version, which the dagboard uses already, or move them all to one of the versions.
 */
export function LibraryMoves({
  git,
  versions,
  options,
  wiring,
  onMove,
  moveTo,
}: LibraryMovesProps) {
  const [others, setOthers] = useState(true);
  const nodes = libraryNodes(wiring.nodesById, git.repo, versions.local);
  if (nodes.length < 2 || versions.local?.includes(git.commit)) return null;
  const nodeIds = nodes.map(({ nodeId }) => nodeId);
  const commits = [...new Set(nodes.map((node) => node.git.commit))];
  const name = (commit: string) => versionName(git.path, commit, versions);
  // Unticked, a move leaves the bricks at the library's other versions where they are
  const moving = others
    ? nodeIds
    : nodes
        .filter((node) => node.git.commit === git.commit)
        .map(({ nodeId }) => nodeId);
  const alignAll = () => {
    const tag = tagAt(git.path, git.commit, versions);
    onMove(
      versionMove(
        git,
        versions,
        { commit: git.commit, ...(tag !== undefined && { tag }) },
        wiring,
        nodeIds,
        true
      )
    );
  };
  return (
    <Stack gap="xs" data-testid="library-moves">
      <Text size="sm">
        {t('The dagboard has {count, plural, one {# Logic Brick} other {# Logic Bricks}} of {repo}, at {versions}.', { count: nodes.length, repo: git.repo, versions: formatList(commits.map(name)) })}
      </Text>
      {commits.length > 1 && (
        <List size="sm" data-testid="library-versions-in-use">
          {versionsInUse(nodes, versions).map((version) => (
            <List.Item key={version.commit}>
              {version.name}:{' '}
              {formatList([
                ...new Set(version.nodes.map((node) => node.git.path)),
              ])}
            </List.Item>
          ))}
        </List>
      )}
      <Group align="flex-end">
        {commits.length > 1 && (
          <Button
            variant="default"
            data-testid="library-align"
            onClick={alignAll}
          >
            {t('Align them all on {version}', { version: name(git.commit) })}
          </Button>
        )}
        {options.length > 0 && (
          <Select
            label={t('Move them all to')}
            placeholder={t('Pick a version')}
            data-testid="library-move"
            // Its options are long ("…, the next major version, which may change its
            // inputs and outputs"), so the list may be wider than the input
            comboboxProps={{ width: 'max-content', position: 'bottom-start' }}
            styles={{ dropdown: { maxWidth: MOVE_LIST_WIDTH } }}
            data={options.map((option) => ({
              value: option.commit,
              label: option.label,
            }))}
            onChange={(commit) => {
              const option = options.find((o) => o.commit === commit);
              if (option) moveTo(option, moving);
            }}
          />
        )}
      </Group>
      {commits.length > 1 && options.length > 0 && (
        <Checkbox
          label={t('Also move the bricks at other versions to the version picked')}
          description={t('So the library ends at one version. Unticked, only the bricks at {version} move.', { version: name(git.commit) })}
          checked={others}
          onChange={(event) => setOthers(event.currentTarget.checked)}
          data-testid="library-move-others"
        />
      )}
    </Stack>
  );
}
