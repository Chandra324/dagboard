// Edit this brick's move of a dagboard onto the user's commit: each function node that uses
// the library at the edited brick's commit, in any case of the repo's path, and no other, and
// Publish my changes' move onto the commit pushed to the user's fork.
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import { describe, expect, it } from 'vitest';

import { repinned } from './repinned.ts';

const OLD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const MINE = 'c'.repeat(40);

const brick = (functionId: string): NodeType => ({
  type: 'function',
  functionId,
  inputs: [],
  outputs: [],
  settings: [],
  doc: '',
});

describe('repinned', () => {
  it("moves each node of the library at the edited commit onto the user's", () => {
    const nodesById: Record<number, NodeType> = {
      1: brick(`github.com/acme/rates@${OLD}/fx.convert`),
      2: brick(`github.com/Acme/Rates@${OLD}/fx.helpers`),
      3: brick(`github.com/acme/rates@${OTHER}/fx.convert`),
      4: brick(`github.com/acme/prices@${OLD}/fx.convert`),
      5: brick('rates/fx.convert'),
    };
    expect(repinned(nodesById, 'github.com/acme/rates', OLD, MINE)).toEqual([
      [1, `github.com/acme/rates@${MINE}/fx.convert`],
      [2, `github.com/Acme/Rates@${MINE}/fx.helpers`],
    ]);
  });

  it("moves them to another repo's commit, such as the user's fork's", () => {
    expect(
      repinned(
        {
          1: brick(`github.com/Acme/Rates@${OLD}/fx.convert`),
          2: brick(`github.com/acme/rates@${OTHER}/fx.convert`),
        },
        'github.com/acme/rates',
        OLD,
        MINE,
        'github.com/ada/rates'
      )
    ).toEqual([[1, `github.com/ada/rates@${MINE}/fx.convert`]]);
  });

  it('moves none where the dagboard has no node of the library at that commit', () => {
    expect(
      repinned(
        { 1: brick(`github.com/acme/rates@${OTHER}/fx.convert`) },
        'github.com/acme/rates',
        OLD,
        MINE
      )
    ).toEqual([]);
  });
});
