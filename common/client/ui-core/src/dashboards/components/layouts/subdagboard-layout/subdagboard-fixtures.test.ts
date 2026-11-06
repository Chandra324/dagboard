import type { DagboardJson } from "@microquant/contracts/shared/dagboard";
import { describe, expect, test } from "vitest";

import { subdagboardFixtures } from "./subdagboard-fixtures.ts";

// A subdagboard whose node 5 is a Date Range, with its from and to under aliases, saved with both
// dates and a third value of its own
const SUBDAGBOARD: Pick<DagboardJson, "dag" | "defaultValues"> = {
  dag: {
    outputSlotAliases: {
      from: { nodeId: 5, slotKey: "from_date" },
      to: { nodeId: 5, slotKey: "to_date" },
      ticker: { nodeId: 7, slotKey: "value" },
    },
  },
  defaultValues: {
    5: {
      items: [
        { name: "from_date", value: { scalar: { string: "2020-01-01" } } },
        { name: "to_date", value: { scalar: { string: "2020-12-31" } } },
        { name: "step", value: { scalar: { string: "day" } } },
      ],
    },
  },
};

describe("the values a subdagboard opens with", () => {
  test("two aliases on one node both arrive, and its other saved value stays", () => {
    const { outputFixtures, hiddenNodeIds } = subdagboardFixtures(
      SUBDAGBOARD,
      {
        "-1": {
          items: [
            { name: "from", value: { scalar: { string: "2024-01-01" } } },
            { name: "to", value: { scalar: { string: "2024-06-30" } } },
          ],
        },
      },
      "sub",
    );
    expect(outputFixtures).toEqual({
      5: {
        items: [
          { name: "step", value: { scalar: { string: "day" } } },
          { name: "from_date", value: { scalar: { string: "2024-01-01" } } },
          { name: "to_date", value: { scalar: { string: "2024-06-30" } } },
        ],
      },
    });
    expect(hiddenNodeIds).toEqual([5]);
  });

  test("one alias replaces only its own slot, and an alias on a node with no saved values gives it that one", () => {
    const { outputFixtures, hiddenNodeIds } = subdagboardFixtures(
      SUBDAGBOARD,
      {
        "-1": {
          items: [
            { name: "to", value: { scalar: { string: "2024-06-30" } } },
            { name: "ticker", value: { scalar: { string: "AAPL" } } },
          ],
        },
      },
      "sub",
    );
    expect(outputFixtures[5]!.items).toEqual([
      { name: "from_date", value: { scalar: { string: "2020-01-01" } } },
      { name: "step", value: { scalar: { string: "day" } } },
      { name: "to_date", value: { scalar: { string: "2024-06-30" } } },
    ]);
    expect(outputFixtures[7]).toEqual({
      items: [{ name: "value", value: { scalar: { string: "AAPL" } } }],
    });
    expect(hiddenNodeIds).toEqual([5, 7]);
  });

  test("keeps the values passed by node id, adds an alias to them, and skips an unknown alias", () => {
    const { outputFixtures, hiddenNodeIds } = subdagboardFixtures(
      SUBDAGBOARD,
      {
        9: { items: [{ name: "x", value: { scalar: { string: "kept" } } }] },
        5: { items: [{ name: "step", value: { scalar: { string: "week" } } }] },
        "-1": {
          items: [
            { name: "from", value: { scalar: { string: "2024-01-01" } } },
            { name: "nowhere", value: { scalar: { string: "lost" } } },
          ],
        },
      },
      "sub",
    );
    expect(outputFixtures).toEqual({
      9: { items: [{ name: "x", value: { scalar: { string: "kept" } } }] },
      5: {
        items: [
          { name: "step", value: { scalar: { string: "week" } } },
          { name: "from_date", value: { scalar: { string: "2024-01-01" } } },
        ],
      },
    });
    expect(hiddenNodeIds).toEqual([5]);
  });
});
