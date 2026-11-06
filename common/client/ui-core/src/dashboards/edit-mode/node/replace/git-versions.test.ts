// A git brick's other versions, on a fake library, rates, tagged v1.2.0, v1.3.0 and v2.0.0,
// whose main branch has an unreleased head: which version each option of Replace brick… targets,
// the API check that flags a minor tag that changes an API, and moving a dagboard's three nodes of
// the library, aligned on one version or all upgraded to another; and the versions a dagboard
// uses, newest first, with the tag past the newest it may upgrade to.
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import type { GitVersions } from '@microquant/contracts/sources';
import type {
  FunctionNode,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { describe, expect, it } from 'vitest';

import { functionNodeOf } from '../function/Selection.tsx';
import {
  breaks,
  claimsSameApi,
  gitVersionOptions,
  libraryNodes,
  libraryUpgrade,
  tagAt,
  versionName,
  versionsInUse,
} from './git-versions.ts';
import { apiText, planMove, type VersionMove } from './GitVersionMove.tsx';

const REPO = 'github.com/acme/rates';
const V120 = '1'.repeat(40);
const V130 = '2'.repeat(40);
const V200 = '3'.repeat(40);
const HEAD = '4'.repeat(40);

const VERSIONS: GitVersions = {
  repo: REPO,
  // As the host lists them, which isn't by version
  tags: [
    { name: 'v1.3.0', commit: V130 },
    { name: 'v2.0.0', commit: V200 },
    { name: 'v1.2.0', commit: V120 },
    { name: 'models/v9.0.0', commit: HEAD },
  ],
  head: { branch: 'main', commit: HEAD },
};
// models/v9.0.0 is another library's, so the head is unreleased for rates' bricks

const FLOAT = { scalar: 'FLOAT' } as const;
const brick = (...inputs: string[]): FunctionMetadataJson =>
  ({
    doc: '',
    inputs: inputs.map((name) => ({ name, spec: { dataType: FLOAT } })),
    outputs: [{ name: '', dataType: FLOAT }],
  }) as FunctionMetadataJson;

const at = (commit: string, path: string) => `${REPO}@${commit}/${path}`;
const node = (id: string, ...inputs: string[]): FunctionNode =>
  functionNodeOf(id, brick(...inputs));

describe("a git brick's other versions", () => {
  it('are the newest of its major, the next major, the latest tag and the unreleased head', () => {
    expect(gitVersionOptions('fx.convert', V120, VERSIONS)).toEqual([
      {
        kind: 'minor',
        commit: V130,
        tag: 'v1.3.0',
        label: 'v1.3.0, the newest v1',
      },
      {
        kind: 'major',
        commit: V200,
        tag: 'v2.0.0',
        label:
          'v2.0.0, the next major version, which may change its inputs and outputs',
      },
      {
        kind: 'head',
        commit: HEAD,
        label: 'main at 4444444, not released yet',
      },
    ]);
  });

  it('offer each version once, and never the one the brick is at', () => {
    expect(
      gitVersionOptions('fx.convert', V130, VERSIONS).map(({ kind, tag }) => [
        kind,
        tag,
      ])
    ).toEqual([
      ['major', 'v2.0.0'],
      ['head', undefined],
    ]);
    expect(
      gitVersionOptions('fx.convert', V200, VERSIONS).map(({ kind }) => kind)
    ).toEqual(['head']);
    // At the head, which no tag names, the brick has no major: the latest tag is offered
    expect(
      gitVersionOptions('fx.convert', HEAD, VERSIONS).map(({ kind, tag }) => [
        kind,
        tag,
      ])
    ).toEqual([['latest', 'v2.0.0']]);
  });

  it('read a repo of several libraries by the tags of the brick’s own', () => {
    const several: GitVersions = {
      ...VERSIONS,
      tags: [
        { name: 'rates/v1.2.0', commit: V120 },
        { name: 'rates/v1.3.0', commit: V130 },
        { name: 'models/v1.4.0', commit: V200 },
      ],
    };
    expect(
      gitVersionOptions('rates.fx.convert', V120, several).map(({ tag }) => tag)
    ).toEqual(['rates/v1.3.0', undefined]);
    expect(tagAt('models.ols', V200, several)).toBe('models/v1.4.0');
    expect(tagAt('rates.fx.convert', V200, several)).toBeUndefined();
  });

  it('are named by their tag, or their commit', () => {
    expect(versionName('fx.convert', V130, VERSIONS)).toBe('v1.3.0');
    expect(versionName('fx.convert', HEAD, VERSIONS)).toBe('4444444');
    expect(versionName('fx.convert', V130, undefined)).toBe('2222222');
  });
});

describe('the API check', () => {
  it('takes two tags of one major version as claiming the same API', () => {
    expect(claimsSameApi('v1.2.0', 'v1.3.0')).toBe(true);
    expect(claimsSameApi('v1.2.0', 'v2.0.0')).toBe(false);
    expect(claimsSameApi('v1.2.0', undefined)).toBe(false);
    expect(claimsSameApi(undefined, 'v1.3.0')).toBe(false);
  });
});

// The dagboard: fx.convert twice, at v1.2.0 and v1.3.0, and fx.invert at v1.2.0
const NODES: Record<number, NodeType> = {
  1: node(at(V120, 'fx.convert'), 'x', 'rate'),
  2: node(at(V130, 'fx.convert'), 'x', 'rate'),
  3: node(at(V120, 'fx.invert'), 'x'),
  4: node('_root.lib/examples/math.sqrt', 'x'),
};
const WIRING = { nodesById: NODES, edges: [], nodeAliases: {} };

const moveTo = (
  commit: string,
  tag: string | undefined,
  nodeIds: number[]
): VersionMove => {
  const nodes = libraryNodes(NODES, REPO).filter(({ nodeId }) =>
    nodeIds.includes(nodeId)
  );
  return {
    repo: REPO,
    commit,
    ...(tag !== undefined && { tag }),
    name: tag ?? commit.slice(0, 7),
    nodes: nodes.map((n) => ({
      ...n,
      ...(tagAt(n.git.path, n.git.commit, VERSIONS) !== undefined && {
        tag: tagAt(n.git.path, n.git.commit, VERSIONS),
      }),
    })),
    trusted: false,
  };
};

describe("moving a library's nodes to a version", () => {
  it("finds the dagboard's nodes of the library", () => {
    expect(libraryNodes(NODES, 'github.com/Acme/Rates')).toEqual([
      { nodeId: 1, git: { repo: REPO, commit: V120, path: 'fx.convert' } },
      { nodeId: 2, git: { repo: REPO, commit: V130, path: 'fx.convert' } },
      { nodeId: 3, git: { repo: REPO, commit: V120, path: 'fx.invert' } },
    ]);
  });

  it('leaves out a node pinned to a commit only the workspace has, which has no versions without its base', () => {
    const local = { ...VERSIONS, local: [V130] };
    expect(gitVersionOptions('fx.convert', V130, local)).toEqual([]);
    expect(
      libraryNodes(NODES, REPO, local.local).map(({ nodeId }) => nodeId)
    ).toEqual([1, 3]);
  });

  it("offers the user's change its base, then the base's versions, each without the change", () => {
    const MINE = '5'.repeat(40);
    const local = { ...VERSIONS, local: [MINE], bases: { [MINE]: V120 } };
    expect(
      gitVersionOptions('fx.convert', MINE, local).map(({ kind, tag }) => [
        kind,
        tag,
      ])
    ).toEqual([
      ['base', 'v1.2.0'],
      ['minor', 'v1.3.0'],
      ['major', 'v2.0.0'],
      ['head', undefined],
    ]);
    expect(gitVersionOptions('fx.convert', MINE, local)[0]).toEqual({
      kind: 'base',
      commit: V120,
      tag: 'v1.2.0',
      label: 'v1.2.0, the version your change starts on, without it',
    });
    // An untagged base is named by its short hash
    expect(
      gitVersionOptions('fx.convert', MINE, {
        ...local,
        bases: { [MINE]: HEAD },
      })[0]
    ).toMatchObject({
      kind: 'base',
      commit: HEAD,
      label: expect.stringMatching(/^4444444, /),
    });
  });

  it('upgrades a node within its major, keeping its API, to the version’s brick', () => {
    const move = moveTo(V130, 'v1.3.0', [1]);
    const [convert] = planMove(move, WIRING, () => brick('x', 'rate'));
    expect(convert).toMatchObject({
      path: 'fx.convert',
      nodeIds: [1],
      flagged: false,
    });
    expect(convert!.change!.next.functionId).toBe(at(V130, 'fx.convert'));
    expect(apiText(convert!, move)).toBe(
      'fx.convert keeps its inputs and outputs.'
    );
  });

  it('flags a minor tag that changes an API, and not a major one', () => {
    const minor = moveTo(V130, 'v1.3.0', [1]);
    const [flagged] = planMove(minor, WIRING, () => brick('x'));
    expect(flagged!.flagged).toBe(true);
    expect(apiText(flagged!, minor)).toBe(
      "v1.3.0 is a minor or patch version, but it removes the input rate of fx.convert, which only a major version may: you'll say where its slots go."
    );
    const major = moveTo(V200, 'v2.0.0', [1]);
    const [mapped] = planMove(major, WIRING, () => brick('x'));
    expect(mapped!.flagged).toBe(false);
    expect(apiText(mapped!, major)).toBe(
      "v2.0.0 removes the input rate of fx.convert: you'll say where its slots go."
    );
    // An optional input added keeps the API
    const [optional] = planMove(
      minor,
      WIRING,
      () =>
        ({
          ...brick('x', 'rate'),
          inputs: [
            ...brick('x', 'rate').inputs!,
            {
              name: 'scale',
              spec: { dataType: FLOAT, defaultValue: { scalar: { float: 1 } } },
            },
          ],
        }) as FunctionMetadataJson
    );
    expect(optional!.flagged).toBe(false);
  });

  it('aligns three nodes on one version, moving only those at another', () => {
    const align = { ...moveTo(V130, 'v1.3.0', [1, 2, 3]), trusted: true };
    const planned = planMove(align, WIRING, (path) =>
      path === 'fx.convert' ? brick('x', 'rate') : brick('x')
    );
    expect(planned.map(({ path, nodeIds }) => [path, nodeIds])).toEqual([
      ['fx.convert', [1]],
      ['fx.invert', [3]],
    ]);
    expect(planned.map(({ change }) => change!.next.functionId)).toEqual([
      at(V130, 'fx.convert'),
      at(V130, 'fx.invert'),
    ]);
  });

  it("plans a brick's nodes apart where their versions' slots differ", () => {
    const nodes = {
      ...NODES,
      1: node(at(V120, 'fx.convert'), 'x'),
    };
    const upgrade = moveTo(V200, 'v2.0.0', [1, 2]);
    const planned = planMove(upgrade, { ...WIRING, nodesById: nodes }, () =>
      brick('x', 'rate')
    );
    expect(planned.map(({ nodeIds, from }) => [nodeIds, from])).toEqual([
      [[1], ['v1.2.0']],
      [[2], ['v1.3.0']],
    ]);
    expect(planned.map(({ change }) => breaks(change!))).toEqual([true, false]);
    expect(planned.map((brick) => apiText(brick, upgrade))).toEqual([
      "v2.0.0 adds the input rate of fx.convert at v1.2.0: you'll say where its slots go.",
      'fx.convert at v1.3.0 keeps its inputs and outputs.',
    ]);
    // Nodes at several versions with the same slots are planned together
    const [both] = planMove(upgrade, WIRING, () => brick('x', 'rate'));
    expect(both).toMatchObject({ nodeIds: [1, 2] });
    expect(both!.from).toBeUndefined();
  });

  it('upgrades all three to one version, leaving a brick the version hasn’t', () => {
    const upgrade = moveTo(V200, 'v2.0.0', [1, 2, 3]);
    const planned = planMove(upgrade, WIRING, (path) =>
      path === 'fx.convert' ? brick('x', 'rate') : undefined
    );
    expect(planned.map(({ path, nodeIds }) => [path, nodeIds])).toEqual([
      ['fx.convert', [1, 2]],
      ['fx.invert', [3]],
    ]);
    expect(planned[0]!.change!.next.functionId).toBe(at(V200, 'fx.convert'));
    expect(planned[1]!.change).toBeUndefined();
    expect(apiText(planned[1]!, upgrade)).toBe(
      'v2.0.0 has no fx.invert, so its nodes stay where they are.'
    );
  });
});

describe('the versions a dagboard uses of a library', () => {
  const OTHER = '5'.repeat(40);
  const used = (...commits: string[]) =>
    commits.map((commit, nodeId) => ({
      nodeId,
      git: { repo: REPO, commit, path: 'fx.convert' },
    }));
  const names = (commits: string[]) =>
    versionsInUse(used(...commits), VERSIONS).map(({ name }) => name);

  it('are the head, then the tagged ones, newest first, then the others as the nodes first use them', () => {
    expect(names([V120, V200, V130, V120])).toEqual([
      'v2.0.0',
      'v1.3.0',
      'v1.2.0',
    ]);
    expect(names([OTHER, V120, HEAD])).toEqual([
      '4444444',
      'v1.2.0',
      '5555555',
    ]);
    expect(
      versionsInUse(used(V120, V130, V120), VERSIONS)[1]!.nodes.map(
        ({ nodeId }) => nodeId
      )
    ).toEqual([0, 2]);
  });

  it('may upgrade to the newest of its major, else the next major, and from an untagged version to none', () => {
    const upgrade = (commit: string) =>
      libraryUpgrade(versionsInUse(used(commit), VERSIONS)[0]!, VERSIONS)?.tag;
    expect(upgrade(V120)).toBe('v1.3.0');
    expect(upgrade(V130)).toBe('v2.0.0');
    expect(upgrade(V200)).toBeUndefined();
    expect(upgrade(HEAD)).toBeUndefined();
    expect(upgrade(OTHER)).toBeUndefined();
  });
});
