import type { NodeSlot } from '../types/DashboardWrapper.ts';

export function canUseAlias(
  nodeAliases: Record<string, NodeSlot>,
  alias: string,
  nodeId: number,
  slotKey: string
) {
  // An empty alias clears the slot's, which is always allowed
  if (alias === '') {
    return true;
  }
  const existingAliasValue = nodeAliases[alias];
  if (existingAliasValue) {
    if (
      existingAliasValue.slotKey === slotKey &&
      existingAliasValue.nodeId == nodeId
    ) {
      // no change
    } else {
      // existing alias already exists, cannot update
      return false;
    }
  }
  return true;
}
