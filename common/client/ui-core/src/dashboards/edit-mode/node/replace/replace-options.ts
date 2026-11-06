// What Replace brick… offers in place of a node's brick: the brick in its library's
// other environments, the user's own copy of an outside brick, and every other brick of its kind the dagboard may use,
// ranked by how many of the node's slots map onto it. Only bricks the user may run are offered: the
// org's, the libraries it allows, and those other orgs share with the user. A git library's
// brick's other versions are its library's tags instead (git-versions.ts).
import { isOfficial } from '@microquant/contracts/names';
import type { FunctionsMetadataJson } from '@microquant/contracts/shared/faasd';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import {
  mapSlots,
  type SlotMapping,
} from '@microquant/model/dashboards/utils/slot-mapping';

import type { Scope } from '../../../../core/tenant/scope.ts';
import {
  brickKindOf,
  functionNameToInfo,
  removeOrgPrefix,
  type FunctionInfo,
} from '../../../../functions/utils/fn-utils.ts';
import { functionNodeOf } from '../function/Selection.tsx';

/** A brick the picker offers, with how many of the node's slots map onto it. */
export interface ReplaceOption {
  id: string;
  label: string;
  node: FunctionNode;
  /** The node's slots that map onto it, of `slots`. */
  mapped: number;
  slots: number;
}

/** The picker's groups, each in the order it shows them. */
export interface ReplaceOptions {
  /** The same module path in another of its library's environments. */
  versions: ReplaceOption[];
  /** For an outside brick, a library's, the user's own bricks of the same module path. */
  own: ReplaceOption[];
  /** Every other brick of its kind, the ones more of whose slots map first. */
  others: ReplaceOption[];
  /**
   * The org that shares the node's brick with the user, when it's another org's: it
   * shares the brick to run, not its code, so the user can't copy it.
   */
  sharedBy?: string;
}

/** How many of a mapping's slots map to one. */
function mappedCount(mapping: SlotMapping): number {
  return [
    ...Object.values(mapping.inputs),
    ...Object.values(mapping.outputs),
  ].filter((slot) => slot !== null).length;
}

function infoOf(id: string, scope: Scope): FunctionInfo | undefined {
  try {
    return functionNameToInfo(id, scope);
  } catch {
    return undefined;
  }
}

/**
 * Whether the brick `info` is of the user's org, where the dagboard is: the org's, the user's own,
 * a source's, or the app's libraries'. In the single-user edition every brick is; in the multi-user
 * edition, another org's brick isn't, and the user may run it only where that org shares it.
 */
function ofTheOrg(info: FunctionInfo, scope: Scope): boolean {
  return (
    info.type === 'private' ||
    info.type === 'source' ||
    info.org === scope.org ||
    isOfficial(info)
  );
}

/** The org that shares the brick `id` with the user, when it's another org's, or undefined. */
export function sharedByOf(id: string, scope: Scope): string | undefined {
  const info = infoOf(id, scope);
  return info === undefined || ofTheOrg(info, scope) ? undefined : info.org;
}

// Whether `a` and `b` are of one library, in any of its environments: the same org and bucket
const sameLibrary = (a: FunctionInfo, b: FunctionInfo): boolean =>
  a.type === b.type && a.org === b.org && a.bucket === b.bucket;

/** Orders options the more of whose slots map first, then by their labels. */
export const byMapping = (a: ReplaceOption, b: ReplaceOption): number =>
  b.mapped - a.mapped || a.label.localeCompare(b.label);

/**
 * What the picker offers in place of `node`'s brick, from `items`, the bricks the dagboard may use.
 * The node's own brick isn't offered, and nor is a brick of the other kind. In the multi-user
 * edition, `shared` holds the bricks other orgs share with the user: another org's brick is offered
 * only if it's one of them, and never as the user's own copy. Without `shared`, as in the single-user
 * edition, every brick of `items` is offered.
 */
export function replaceOptions(
  node: FunctionNode,
  items: FunctionsMetadataJson['items'],
  scope: Scope,
  shared?: FunctionsMetadataJson['items']
): ReplaceOptions {
  const bricks = { ...items, ...shared };
  // another org's brick, where orgs share bricks
  const outside = (info: FunctionInfo) =>
    shared !== undefined && !ofTheOrg(info, scope);
  const current = infoOf(node.functionId, scope);
  const kind = brickKindOf(bricks[node.functionId]);
  const slots = node.inputs.length + node.outputs.length;
  const versions: ReplaceOption[] = [];
  const own: ReplaceOption[] = [];
  const others: ReplaceOption[] = [];
  Object.entries(bricks).forEach(([id, metadata]) => {
    const info = infoOf(id, scope);
    if (
      id === node.functionId ||
      info === undefined ||
      brickKindOf(metadata) !== kind ||
      (outside(info) && !(id in (shared ?? {})))
    ) {
      return;
    }
    const replacement = functionNodeOf(id, metadata);
    const option: ReplaceOption = {
      id,
      label: removeOrgPrefix(id),
      node: replacement,
      mapped: mappedCount(mapSlots(node, replacement)),
      slots,
    };
    const samePath = info.name === current?.name;
    if (current !== undefined && samePath && sameLibrary(current, info)) {
      versions.push(option);
    } else if (
      current?.type === 'permanent' &&
      info.type !== 'permanent' &&
      !outside(info) &&
      samePath
    ) {
      own.push(option);
    } else {
      others.push(option);
    }
  });
  return {
    versions: versions.sort((a, b) => a.label.localeCompare(b.label)),
    own,
    others: others.sort(byMapping),
    sharedBy:
      shared === undefined ? undefined : sharedByOf(node.functionId, scope),
  };
}
