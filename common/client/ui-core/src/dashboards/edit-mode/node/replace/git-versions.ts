// A git brick's other versions: Replace brick… offers the versions of its library that its
// host has, by their version tags, and the default branch's head past them. Within
// its major version, a minor or patch tag may not change a released brick's API; a tag that does
// is flagged, and its nodes go through the mapping step, as the next major's do. A dagboard's
// bricks of one library move together too: aligned on one version, or all moved to another.
import { t } from '@microquant/model/core/i18n/locale';
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import {
  gitReference,
  parseVersionTag,
  type GitReference,
  type GitVersions,
} from '@microquant/contracts/sources';
import type {
  FunctionNode,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import {
  breaksApi,
  compareSlots,
  type ApiChanges,
} from '@microquant/model/dashboards/utils/brick-api';

import { functionNodeOf } from '../function/Selection.tsx';

/**
 * Which version an option is: the newest of the brick's major version, the next major's newest,
 * the latest tag, the default branch's head, which no tag names yet, or for the user's own change,
 * the version it starts on.
 */
type GitVersionKind = 'minor' | 'major' | 'latest' | 'head' | 'base';

/** A version Replace brick… offers in place of a git brick's commit. */
export interface GitVersionOption {
  kind: GitVersionKind;
  commit: string;
  /** Its version tag, for all but the head. */
  tag?: string;
  label: string;
}

/** A version tag that applies to a brick, with its numbers. */
interface Tagged {
  name: string;
  commit: string;
  numbers: [number, number, number];
}

const newer = (a: Tagged, b: Tagged) =>
  a.numbers[0] - b.numbers[0] ||
  a.numbers[1] - b.numbers[1] ||
  a.numbers[2] - b.numbers[2];

/**
 * The version tags that name versions of the brick at `path`, newest first: `vX.Y.Z`, and in a
 * repo of several libraries, `<library>/vX.Y.Z`, whose library is the path's first part.
 */
function tagsOf(path: string, { tags }: GitVersions): Tagged[] {
  const library = path.split('.')[0];
  return tags
    .flatMap(({ name, commit }) => {
      const tag = parseVersionTag(name);
      return tag !== undefined &&
        (tag.library === undefined || tag.library === library)
        ? [{ name, commit, numbers: tag.numbers }]
        : [];
    })
    .sort((a, b) => newer(b, a));
}

/** The newest version tag at `commit` of the brick at `path`, or undefined when none names it. */
export function tagAt(
  path: string,
  commit: string,
  versions: GitVersions
): string | undefined {
  return tagsOf(path, versions).find((tag) => tag.commit === commit)?.name;
}

/** A version as the editor names it: its tag, or its commit's short hash. */
export function versionName(
  path: string,
  commit: string,
  versions: GitVersions | undefined
): string {
  return (versions && tagAt(path, commit, versions)) ?? commit.slice(0, 7);
}

const MAJOR = (tag: Tagged) => `v${tag.numbers[0]}`;

/**
 * The versions Replace brick… offers in place of the brick at `path`, pinned to `commit`, from
 * its library's `versions`, each once, and never `commit`: within the brick's major version, the
 * newest minor or patch; the next major's newest; the latest tag; and the default branch's head,
 * when no tag names it. Without a tag at `commit`, as for the head, it has no major, so only the
 * latest tag and the head are offered. For a commit only the workspace has, the user's change,
 * the version it starts on, its base, first, then those of the base, each without the
 * change: none when the workspace doesn't know its base.
 */
export function gitVersionOptions(
  path: string,
  commit: string,
  versions: GitVersions
): GitVersionOption[] {
  if (versions.local?.includes(commit)) {
    const base = versions.bases?.[commit];
    if (base === undefined) return [];
    const tag = tagAt(path, base, versions);
    return [
      {
        kind: 'base',
        commit: base,
        ...(tag !== undefined && { tag }),
        label: t('{version}, the version your change starts on, without it', { version: tag ?? base.slice(0, 7) }),
      },
      ...gitVersionOptions(path, base, versions),
    ];
  }
  const tags = tagsOf(path, versions);
  const current = tags.find((tag) => tag.commit === commit);
  const options: GitVersionOption[] = [];
  const add = (option: GitVersionOption) => {
    if (
      option.commit !== commit &&
      !options.some(({ commit: c }) => c === option.commit)
    ) {
      options.push(option);
    }
  };
  const tagged = (kind: GitVersionKind, tag: Tagged, label: string) =>
    add({ kind, commit: tag.commit, tag: tag.name, label });
  if (current !== undefined) {
    const minor = tags.find(
      (tag) => tag.numbers[0] === current.numbers[0] && newer(tag, current) > 0
    );
    if (minor)
      tagged('minor', minor, t('{version}, the newest {major}', { version: minor.name, major: MAJOR(minor) }));
    const later = tags.filter((tag) => tag.numbers[0] > current.numbers[0]);
    const next = Math.min(...later.map((tag) => tag.numbers[0]));
    const major = later.find((tag) => tag.numbers[0] === next);
    if (major) {
      tagged(
        'major',
        major,
        t('{version}, the next major version, which may change its inputs and outputs', { version: major.name })
      );
    }
  }
  const latest = tags[0];
  if (latest) tagged('latest', latest, t('{version}, the latest', { version: latest.name }));
  const { head } = versions;
  if (!tags.some((tag) => tag.commit === head.commit)) {
    add({
      kind: 'head',
      commit: head.commit,
      label: t('{branch} at {commit}, not released yet', { branch: head.branch, commit: head.commit.slice(0, 7) }),
    });
  }
  return options;
}

/**
 * Whether moving from the version tagged `from` to the one tagged `to` claims to keep the API:
 * both are version tags of one major version, so `to` is a minor or patch of `from`'s.
 */
export function claimsSameApi(from?: string, to?: string): boolean {
  const [a, b] = [from, to].map((tag) =>
    tag === undefined ? undefined : parseVersionTag(tag)
  );
  return a !== undefined && b !== undefined && a.numbers[0] === b.numbers[0];
}

/** A dagboard's function node that uses a git library's brick, with its reference. */
export interface LibraryNode {
  nodeId: number;
  git: GitReference;
}

/**
 * The function nodes of `nodesById` that use a brick of `repo`, a git library, in id order, but
 * those pinned to one of the `local` commits, which only the workspace has.
 */
export function libraryNodes(
  nodesById: Readonly<Record<number, NodeType>>,
  repo: string,
  local: readonly string[] = []
): LibraryNode[] {
  return Object.keys(nodesById)
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((nodeId) => {
      const node = nodesById[nodeId]!;
      const git =
        node.type === 'function' ? gitReference(node.functionId) : undefined;
      return git !== undefined &&
        git.repo.toLowerCase() === repo.toLowerCase() &&
        !local.includes(git.commit)
        ? [{ nodeId, git }]
        : [];
    });
}

/** A git library's brick pinned to a commit, `<repo>@<commit>/<module.path>`. */
export const gitBrickId = (repo: string, commit: string, path: string) =>
  `${repo}@${commit}/${path}`;

/**
 * Moving a node to another version: the node its brick at that version makes, and the changes of
 * its slots that break its API, which the node then goes through the mapping step for. None
 * breaks where the node keeps its wires and values as they are.
 */
export interface VersionChange {
  next: FunctionNode;
  breaking: ApiChanges;
}

/** What moving `node` to its brick's `metadata` at `commit` changes. */
export function versionChange(
  node: FunctionNode,
  git: GitReference,
  commit: string,
  metadata: FunctionMetadataJson
): VersionChange {
  const next = functionNodeOf(gitBrickId(git.repo, commit, git.path), metadata);
  const changes = compareSlots(node, next);
  return {
    next,
    breaking: {
      inputs: changes.inputs.filter((change) => breaksApi('inputs', change)),
      outputs: changes.outputs.filter((change) => breaksApi('outputs', change)),
    },
  };
}

/** Whether a change breaks the node's API. */
export const breaks = ({ breaking }: VersionChange) =>
  breaking.inputs.length + breaking.outputs.length > 0;

/** A change's breaking changes as a sentence's part, such as `removes the input x, retypes the output`. */
export function breakingText({ breaking }: VersionChange): string {
  return (['inputs', 'outputs'] as const)
    .flatMap((side) =>
      breaking[side].map(({ name, kind }) =>
        name
          ? t(
              '{kind, select, added {adds the {side, select, inputs {input} other {output}} {name}} removed {removes the {side, select, inputs {input} other {output}} {name}} retyped {retypes the {side, select, inputs {input} other {output}} {name}} other {changes the {side, select, inputs {input} other {output}} {name}}}',
              { kind, side, name }
            )
          : t(
              '{kind, select, added {adds the {side, select, inputs {input} other {output}}} removed {removes the {side, select, inputs {input} other {output}}} retyped {retypes the {side, select, inputs {input} other {output}}} other {changes the {side, select, inputs {input} other {output}}}}',
              { kind, side }
            )
      )
    )
    .join(', ');
}

/** A version of a git library a dagboard uses, with its nodes there. */
export interface VersionInUse {
  commit: string;
  /** Its version tag, if one names it. */
  tag?: string;
  /** Its tag, or its commit's short hash. */
  name: string;
  nodes: LibraryNode[];
}

/**
 * The versions `nodes`, of one git library, are at, newest first: the default branch's head, then
 * the tagged ones, newest tag first, then the others in the order the nodes first use them, as
 * the host gives no commit's date.
 */
export function versionsInUse(
  nodes: readonly LibraryNode[],
  versions: GitVersions
): VersionInUse[] {
  const inUse = new Map<string, VersionInUse>();
  nodes.forEach((node) => {
    const { commit, path } = node.git;
    const version = inUse.get(commit);
    if (version !== undefined) {
      version.nodes.push(node);
      return;
    }
    const tag = tagAt(path, commit, versions);
    inUse.set(commit, {
      commit,
      ...(tag !== undefined && { tag }),
      name: tag ?? commit.slice(0, 7),
      nodes: [node],
    });
  });
  const rank = ({ commit, tag }: VersionInUse) =>
    commit === versions.head.commit ? 0 : tag !== undefined ? 1 : 2;
  const numbers = ({ tag }: VersionInUse) =>
    (tag === undefined ? undefined : parseVersionTag(tag)?.numbers) ?? [
      0, 0, 0,
    ];
  return [...inUse.values()].sort((a, b) => {
    const [x, y] = [numbers(a), numbers(b)];
    return rank(a) - rank(b) || y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
  });
}

/**
 * The version tag past `newest`, the newest version of its library a dagboard uses, that it may
 * upgrade to: the newest of its major version, or else the next major's newest. None for
 * a version no tag names, which no tag is known to be newer than.
 */
export function libraryUpgrade(
  newest: VersionInUse,
  versions: GitVersions
): GitVersionOption | undefined {
  if (newest.tag === undefined) return undefined;
  const options = gitVersionOptions(
    newest.nodes[0]!.git.path,
    newest.commit,
    versions
  );
  return (
    options.find(({ kind }) => kind === 'minor') ??
    options.find(({ kind }) => kind === 'major')
  );
}
