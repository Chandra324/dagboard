// Moving a dagboard's git bricks to another version of their library, from Replace
// brick…: one node, from Other versions, or every brick of the library in the dagboard. Before
// anything runs, the user reviews what the version changes, file by file, with its commits, the
// API check of each brick, by the metadata the repo keeps, and what a scan finds in its code,
// and trusts it. A version the dagboard's bricks use already was trusted, so
// aligning on it needs no review. Then each node whose API the version breaks goes through the
// mapping step, as the next major's do and as a minor tag that changes an API is flagged to, and
// the others move as they are. A brick the version doesn't have stays where it is. From the user's
// own change, the review is of what the version changes from the change's base, and shows
// the change, which the version leaves out: nothing merges it, so the user makes it again by hand.
// Nodes at several versions, which the move aligns, are reviewed from each version in turn,
// and a brick's nodes whose slots differ between their versions are checked and mapped apart.
import { formatList, t } from '@microquant/model/core/i18n/locale';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  Button,
  Code,
  getDefaultZIndex,
  Group,
  List,
  Loader,
  ScrollArea,
  Stack,
  Text,
} from '@mantine/core';
import { isWidgetCode } from '@microquant/api-core';
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import type { GitVersionReview } from '@microquant/contracts/sources';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import { compareSlots } from '@microquant/model/dashboards/utils/brick-api';
import {
  mapSlots,
  type SlotMapping,
  type Wiring,
} from '@microquant/model/dashboards/utils/slot-mapping';

import { useBackend } from '../../../../core/backend/BackendProvider.tsx';
import { rejectionMessage } from '../../../../core/backend/errors.ts';
import {
  CodeFindings,
  dagboardsDescription,
} from '../../../../core/bundles/untrusted/CodeFindings.tsx';
import { TrustDialog } from '../../../../core/bundles/untrusted/TrustDialog.tsx';
import {
  Commits,
  fileKind,
  OtherFiles,
  trustFile,
} from '../../../../core/sources/SourceUpdateDialog.tsx';
import {
  breakingText,
  breaks,
  claimsSameApi,
  gitBrickId,
  versionChange,
  type LibraryNode,
  type VersionChange,
} from './git-versions.ts';

/** A move of a git library's nodes to one of its versions. */
export interface VersionMove {
  repo: string;
  commit: string;
  /** The version's tag, if it has one. */
  tag?: string;
  /** The version as the editor names it: its tag, or its commit's short hash. */
  name: string;
  /** The nodes that move, the one Replace brick… opened on first, with the tags of the versions they're at, if any. */
  nodes: (LibraryNode & { tag?: string })[];
  /** Whether the dagboard's bricks use the version already, so the user trusted it: aligning on it needs no review. */
  trusted: boolean;
  /** For a move from the user's own change, the version it starts on, as the editor names it. */
  base?: string;
}

/** A replace the move makes: nodes of one brick, to the brick at the version, with where each slot goes. */
interface Replacement {
  nodeIds: number[];
  node: FunctionNode;
  mapping: SlotMapping;
}

/** The mapping step for a brick whose API the version breaks, for its nodes. */
type RenderMapper = (props: {
  nodeIds: number[];
  next: FunctionNode;
  /** Why it maps, such as the flag on a minor tag that changes the API. */
  note?: ReactNode;
  /** With the nodes it maps, when the user chose others too. Default: `nodeIds`. */
  onMapped: (mapping: SlotMapping, nodeIds?: number[]) => void;
  onCancel: () => void;
}) => ReactNode;

interface GitVersionMoveProps {
  move: VersionMove;
  /** The dagboard as it was when Replace brick… opened. */
  wiring: Wiring;
  renderMapper: RenderMapper;
  onReplace: (replacements: Replacement[]) => void;
  onBack: () => void;
  onCancel: () => void;
}

/**
 * A brick of the move, by module path, at the version: what it changes for its nodes, or that the
 * version hasn't it. Its nodes have the same slots: those of a brick whose slots differ between
 * the versions they're at are planned apart, one plan for each set of slots.
 */
export interface Planned {
  path: string;
  nodeIds: number[];
  /** The versions its nodes are at, as the editor names them, where the brick's nodes are planned apart. */
  from?: string[];
  change?: VersionChange;
  /** Whether a tag of the nodes' major version breaks its API, which a minor or patch may not. */
  flagged: boolean;
}

type Step =
  | { step: 'reading' }
  | { step: 'failed'; message: string }
  | {
      step: 'review';
      /** What the version changes from each version the move's nodes are at, in turn. */
      reviews: GitVersionReview[];
      at: number;
      failed?: string;
    }
  | { step: 'mapping'; planned: Planned[]; at: number; mapped: Replacement[] }
  | { step: 'missing'; planned: Planned[] };

// The nodes of the move, by the brick each uses, that aren't at the version already, in the move's order
function bricksOf(move: VersionMove): { path: string; nodeIds: number[] }[] {
  const bricks = new Map<string, number[]>();
  move.nodes
    .filter(({ git }) => git.commit !== move.commit)
    .forEach(({ nodeId, git }) => {
      bricks.set(git.path, [...(bricks.get(git.path) ?? []), nodeId]);
    });
  return [...bricks].map(([path, nodeIds]) => ({ path, nodeIds }));
}

// Whether two nodes' slots map alike: the same names, types and containers, whatever their order
// or defaults
const sameSlots = (a: FunctionNode, b: FunctionNode) => {
  const changes = compareSlots(a, b);
  return [...changes.inputs, ...changes.outputs].every(
    ({ kind }) => kind === 'default' || kind === 'moved'
  );
};

/**
 * The API check of each brick of a move, by `metadata`, its metadata at the version where the
 * repo keeps it or the version, trusted, gives it, undefined where the version hasn't the brick.
 * A brick's nodes may be at several versions with different slots: each set of slots is
 * checked, and so mapped, on its own, as the first node with it stands for the nodes with it.
 */
export function planMove(
  move: VersionMove,
  wiring: Wiring,
  metadata: (path: string) => FunctionMetadataJson | undefined
): Planned[] {
  const byId = new Map(move.nodes.map((node) => [node.nodeId, node]));
  const nodeOf = (nodeId: number) => wiring.nodesById[nodeId] as FunctionNode;
  return bricksOf(move).flatMap(({ path, nodeIds }): Planned[] => {
    const after = metadata(path);
    if (after === undefined) return [{ path, nodeIds, flagged: false }];
    // The brick's nodes, by their slots, in the move's order
    const groups: number[][] = [];
    nodeIds.forEach((nodeId) => {
      const group = groups.find((ids) =>
        sameSlots(nodeOf(ids[0]!), nodeOf(nodeId))
      );
      if (group) group.push(nodeId);
      else groups.push([nodeId]);
    });
    return groups.map((ids) => {
      const nodes = ids.map((nodeId) => byId.get(nodeId)!);
      const change = versionChange(
        nodeOf(ids[0]!),
        nodes[0]!.git,
        move.commit,
        after
      );
      return {
        path,
        nodeIds: ids,
        ...(groups.length > 1 && {
          from: [
            ...new Set(
              nodes.map(({ git, tag }) => tag ?? git.commit.slice(0, 7))
            ),
          ],
        }),
        change,
        flagged:
          breaks(change) &&
          nodes.some(({ tag }) => claimsSameApi(tag, move.tag)),
      };
    });
  });
}

/** What the API check says of a brick of the move. */
export function apiText(
  { path: brick, from, change, flagged }: Planned,
  move: Pick<VersionMove, 'name'>
): string {
  // Where the brick's nodes are planned apart, the versions these are at
  const path =
    from === undefined
      ? brick
      : t('{path} at {versions}', { path: brick, versions: listText(from) });
  if (change === undefined) {
    return t('{version} has no {path}, so its nodes stay where they are.', { version: move.name, path });
  }
  if (!breaks(change)) return t('{path} keeps its inputs and outputs.', { path });
  const what = breakingText(change);
  return flagged
    ? t("{version} is a minor or patch version, but it {what} of {path}, which only a major version may: you'll say where its slots go.", { version: move.name, what, path })
    : t("{version} {what} of {path}: you'll say where its slots go.", { version: move.name, what, path });
}

export function GitVersionMove({
  move,
  wiring,
  renderMapper,
  onReplace,
  onBack,
  onCancel,
}: GitVersionMoveProps) {
  const { workspaceSources: sources, functionCatalog } = useBackend();
  const [step, setStep] = useState<Step>({ step: 'reading' });
  const [trusting, setTrusting] = useState(false);
  // Each read starts a flow, and closing ends it: an answer for an earlier flow is dropped
  const flow = useRef(0);
  const bricks = bricksOf(move).map(({ path }) => path);
  // The versions the nodes move from, each with its bricks, in the move's order
  const froms = [
    ...new Set(
      move.nodes
        .filter(({ git }) => git.commit !== move.commit)
        .map(({ git }) => git.commit)
    ),
  ].map((commit) => {
    const nodes = move.nodes.filter(({ git }) => git.commit === commit);
    return {
      commit,
      name: nodes[0]!.tag ?? commit.slice(0, 7),
      bricks: [...new Set(nodes.map(({ git }) => git.path))],
    };
  });

  // The plan once the version is trusted, by the metadata the reviews have, or the version gives
  const plan = async (reviews: GitVersionReview[] = []) => {
    const current = flow.current;
    const metadata = new Map<string, FunctionMetadataJson | undefined>();
    for (const path of bricks) {
      const kept = reviews
        .flatMap((review) => review.bricks)
        .find((brick) => brick.path === path);
      if (kept?.present === false) {
        metadata.set(path, undefined);
      } else if (kept?.after !== undefined) {
        metadata.set(path, kept.after);
      } else {
        const info = await functionCatalog.get(
          gitBrickId(move.repo, move.commit, path)
        );
        metadata.set(path, info?.metadata ?? undefined);
      }
    }
    if (current !== flow.current) return;
    next(
      planMove(move, wiring, (path) => metadata.get(path)),
      0,
      []
    );
  };

  // The next brick that maps, from `at`, or the replaces once none is left
  const next = (planned: Planned[], at: number, mapped: Replacement[]) => {
    const i = planned.findIndex(
      (brick, index) =>
        index >= at && brick.change !== undefined && breaks(brick.change)
    );
    if (i >= 0) {
      setStep({ step: 'mapping', planned, at: i, mapped });
      return;
    }
    const moving = planned.filter(({ change }) => change !== undefined);
    if (moving.length === 0) {
      setStep({ step: 'missing', planned });
      return;
    }
    const replacements = [
      ...mapped,
      ...moving
        .filter(({ change }) => !breaks(change!))
        .map(({ nodeIds, change }) => ({
          nodeIds,
          node: change!.next,
          mapping: mapSlots(
            wiring.nodesById[nodeIds[0]!] as FunctionNode,
            change!.next
          ),
        })),
    ];
    onReplace(replacements);
  };

  const read = async () => {
    const current = ++flow.current;
    setStep({ step: 'reading' });
    try {
      if (move.trusted || froms.length === 0) {
        await plan();
        return;
      }
      const reviews: GitVersionReview[] = [];
      for (const from of froms) {
        reviews.push(
          await sources!.reviewGitVersion!({
            repo: move.repo,
            from: from.commit,
            to: move.commit,
            bricks: from.bricks,
          })
        );
      }
      if (current === flow.current) {
        setStep({ step: 'review', reviews, at: 0 });
      }
    } catch (error) {
      if (current === flow.current) {
        setStep({ step: 'failed', message: await rejectionMessage(error) });
      }
    }
  };

  useEffect(() => {
    void read();
    return () => {
      flow.current++;
    };
  }, []);

  const trust = async (reviews: GitVersionReview[]) => {
    setTrusting(true);
    try {
      await sources!.trustGitVersion!({
        repo: move.repo,
        commit: move.commit,
        ...(move.tag !== undefined && { tag: move.tag }),
      });
      setStep({ step: 'reading' });
      await plan(reviews);
    } catch (error) {
      const failed = await rejectionMessage(error);
      setStep((shown) =>
        shown.step === 'review'
          ? { ...shown, failed }
          : { step: 'failed', message: failed }
      );
    } finally {
      setTrusting(false);
    }
  };

  if (step.step === 'review') {
    const { reviews, at } = step;
    const review = reviews[at]!;
    const last = at === reviews.length - 1;
    // Of several versions, which this review is from
    const of =
      reviews.length > 1
        ? ` (${t('{at} of {count}, {bricks, plural, one {{names} is} other {{names} are}} at {version}', {
            at: at + 1,
            count: reviews.length,
            bricks: froms[at]!.bricks.length,
            names: listText(froms[at]!.bricks),
            version: froms[at]!.name,
          })})`
        : '';
    const files = review.files.flatMap((file) => {
      const shown = trustFile(file);
      return shown ? [shown] : [];
    });
    const checked = review.files.filter(
      ({ path, text }) =>
        text !== undefined &&
        (fileKind(path)?.kind === 'brick' || isWidgetCode(path))
    );
    const library = files
      .find(({ kind }) => kind === 'brick')
      ?.path.split('/')[0];
    // The API check by the metadata the repo keeps, for the bricks it keeps it for
    const planned = planMove(
      move,
      wiring,
      (path) => review.bricks.find((brick) => brick.path === path)?.after
    );
    const unkept = review.bricks
      .filter(({ present, after }) => present && after === undefined)
      .map(({ path }) => path);
    return (
      <TrustDialog
        // Each version's review afresh
        key={at}
        opened
        name={t('{repo} at {version}', { repo: move.repo, version: move.name })}
        files={files}
        noBricks={t('No changes to Logic Bricks')}
        note={
          review.local
            ? t('What changed in {repo} from {base}, which your change starts on, to {version}.', {
                repo: move.repo,
                base: move.base ?? review.local.base.slice(0, 7),
                version: move.name,
              })
            : reviews.length > 1
              ? t('What changed in {repo} from {from} to {version}{of}.', { repo: move.repo, from: froms[at]!.name, version: move.name, of })
              : t('{nodes, plural, one {What changed in {repo} from the version the node uses to {version}.} other {What changed in {repo} from the version the nodes use to {version}.}}', {
                  nodes: move.nodes.length,
                  repo: move.repo,
                  version: move.name,
                })
        }
        findings={
          <>
            {review.local && (
              <LocalChanges files={review.local.files} move={move} />
            )}
            <Commits commits={review.commits} />
            <ApiCheck
              planned={planned.filter(
                ({ path, change }) =>
                  change !== undefined ||
                  review.bricks.find((brick) => brick.path === path)
                    ?.present === false
              )}
              move={move}
              unkept={unkept}
            />
            <OtherFiles review={review} />
            <CodeFindings
              name={move.repo}
              description={dagboardsDescription(
                files
                  .filter(({ kind }) => kind === 'dagboard')
                  .map(({ id }) => ({ id }))
              )}
              files={checked.map(({ path, text }) => ({ path, text: text! }))}
              {...(library !== undefined && { modules: [library] })}
              update={{
                diff: checked.map(({ diff }) => diff ?? '').join(''),
                commits: review.commits,
              }}
            />
          </>
        }
        trusting={trusting}
        failed={step.failed}
        trustLabel={
          last
            ? t('Trust and move to {version}', { version: move.name })
            : t('Next: what changed from {version}', { version: froms[at + 1]!.name })
        }
        // Above Replace brick…, which it opens from
        zIndex={getDefaultZIndex('modal') + 1}
        onTrust={() =>
          last
            ? void trust(reviews)
            : setStep({ step: 'review', reviews, at: at + 1 })
        }
        onCancel={onCancel}
      />
    );
  }

  if (step.step === 'mapping') {
    const brick = step.planned[step.at]!;
    return renderMapper({
      nodeIds: brick.nodeIds,
      next: brick.change!.next,
      note: (
        <Text
          size="sm"
          c={brick.flagged ? 'red' : undefined}
          data-testid="version-api"
        >
          {apiText(brick, move)}
        </Text>
      ),
      onMapped: (mapping, nodeIds = brick.nodeIds) =>
        next(step.planned, step.at + 1, [
          ...step.mapped,
          { nodeIds, node: brick.change!.next, mapping },
        ]),
      onCancel,
    });
  }

  return (
    <Stack data-testid="version-move">
      {step.step === 'reading' && (
        <Group gap="sm">
          <Loader size="sm" />
          <Text size="sm">
            {t('Reading {repo} at {version}…', { repo: move.repo, version: move.name })}
          </Text>
        </Group>
      )}
      {step.step === 'failed' && (
        <Alert color="red" title={t("Couldn't move to {version}", { version: move.name })}>
          {step.message}
        </Alert>
      )}
      {step.step === 'missing' && (
        <Alert color="yellow" title={t('Nothing to move to {version}', { version: move.name })}>
          <List size="sm">
            {step.planned.map((brick) => (
              <List.Item key={plannedKey(brick)}>
                {apiText(brick, move)}
              </List.Item>
            ))}
          </List>
        </Alert>
      )}
      <Group justify="space-between">
        <Button variant="default" onClick={onBack}>
          {t('Back')}
        </Button>
        <Group>
          <Button variant="default" onClick={onCancel}>
            {t('Cancel')}
          </Button>
          {step.step === 'failed' && (
            <Button onClick={() => void read()}>{t('Try again')}</Button>
          )}
        </Group>
      </Group>
    </Stack>
  );
}

// Names, joined as a sentence lists them
const listText = (names: string[]): string => formatList(names);

// A brick's plan, as a list's key: its path, and its nodes where they're planned apart
const plannedKey = ({ path, nodeIds }: Planned) =>
  `${path} ${nodeIds.join()}`;

/** The API check of each brick the version changes, by the metadata the repo keeps. */
function ApiCheck({
  planned,
  move,
  unkept,
}: {
  planned: Planned[];
  move: VersionMove;
  unkept: string[];
}) {
  if (planned.length + unkept.length === 0) return null;
  const flagged = planned.some(({ flagged: f }) => f);
  return (
    <Alert
      color={
        flagged
          ? 'red'
          : planned.some(({ change }) => change === undefined || breaks(change))
            ? 'yellow'
            : 'gray'
      }
      title={
        flagged
          ? t('{version} changes an API it may not', { version: move.name })
          : t('Inputs and outputs')
      }
      data-testid="version-api-check"
    >
      <Stack gap={4}>
        <List size="sm">
          {planned.map((brick) => (
            <List.Item key={plannedKey(brick)}>
              {apiText(brick, move)}
            </List.Item>
          ))}
        </List>
        {unkept.length > 0 && (
          <Text size="sm">
            {t("The repo keeps no inputs and outputs for {paths} at {version}, so they're checked once you trust it.", {
              paths: unkept.join(', '),
              version: move.name,
            })}
          </Text>
        )}
      </Stack>
    </Alert>
  );
}

/**
 * The user's own change that a move from it leaves out, file by file, as its diff from the
 * version it starts on: the app merges none of it, so the user makes it again by hand.
 */
function LocalChanges({
  files,
  move,
}: {
  files: GitVersionReview['files'];
  move: VersionMove;
}) {
  return (
    <Alert
      color="yellow"
      title={t('Your change, which {version} leaves out', { version: move.name })}
      data-testid="version-local-changes"
    >
      <Stack gap={4}>
        <Text size="sm">
          {t("The app doesn't merge it: once the brick moves, make it again by hand, with Edit this brick…, if you still need it.")}
        </Text>
        {files.map(({ path, change, diff }) => (
          <Stack key={path} gap={2}>
            <Text size="sm" fw={500}>
              {path} ({change})
            </Text>
            {diff !== undefined && (
              <ScrollArea.Autosize mah={200} type="auto">
                <Code block>{diff}</Code>
              </ScrollArea.Autosize>
            )}
          </Stack>
        ))}
      </Stack>
    </Alert>
  );
}
