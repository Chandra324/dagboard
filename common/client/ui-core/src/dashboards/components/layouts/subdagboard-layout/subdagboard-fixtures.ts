import type { DagboardJson } from "@microquant/contracts/shared/dagboard";
import type { ValueMapJson } from "@microquant/contracts/shared/wire_types";

/**
 * The values a subdagboard opens with, from those its selector passes: each by its node id, and
 * under `-1` by the subdagboard's aliases (`outputSlotAliases`), with the nodes those aliases name,
 * which the subdagboard hides.
 *
 * Each aliased value goes in its node's values in place of the one with its slot's name only, so
 * two aliases on one node, such as a Date Range's from and to, both arrive, and the node's other
 * saved values stay.
 */
export function subdagboardFixtures(
  dashboard: Pick<DagboardJson, "dag" | "defaultValues">,
  passed: Record<string, ValueMapJson> | undefined,
  dashboardId: string,
): { outputFixtures: Record<string, ValueMapJson>; hiddenNodeIds: number[] } {
  const outputFixtures: Record<string, ValueMapJson> = Object.fromEntries(
    Object.entries(passed || {}).filter(([key]) => key !== "-1"),
  );
  const hiddenNodeIds: number[] = [];

  for (const item of passed?.["-1"]?.items || []) {
    if (item.name === undefined || item.value === undefined) {
      continue;
    }
    const vertex = dashboard.dag?.outputSlotAliases?.[item.name];
    if (vertex?.nodeId === undefined || vertex?.slotKey === undefined) {
      console.warn(
        `No node found with alias "${item.name}" in dashboard ${dashboardId}`,
      );
      continue;
    }
    const nodeKey = `${vertex.nodeId}`;
    // The node's values so far: those passed or set for it already, or else those it was saved
    // with, since the merge with the saved dagboard replaces a node's list whole
    const items =
      outputFixtures[nodeKey]?.items ??
      dashboard.defaultValues?.[vertex.nodeId]?.items ??
      [];
    outputFixtures[nodeKey] = {
      ...outputFixtures[nodeKey],
      items: [
        ...items.filter((other) => other.name !== vertex.slotKey),
        { ...item, name: vertex.slotKey },
      ],
    };
    if (!hiddenNodeIds.includes(vertex.nodeId)) {
      hiddenNodeIds.push(vertex.nodeId);
    }
  }

  return { outputFixtures, hiddenNodeIds };
}
