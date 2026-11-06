// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act, useState } from "react";
import type { TableType } from "@microquant/model/dashboards/types/LatestWidgetConfig";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CoordinateRange } from "../../shared/custom/CustomTableWidget.tsx";
import type { SeriesTableVizWidgetProps } from "./config.ts";
import SeriesTableWidget from "./widget.tsx";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The table the widget draws, whose onSelect the tests call as a click would
const drawn = vi.hoisted(() => ({
  onSelect: undefined as undefined | ((range: CoordinateRange) => void),
}));
vi.mock("../../shared/custom/CustomTableWidget.tsx", () => ({
  default: (props: { onSelect: (range: CoordinateRange) => void }) => {
    drawn.onSelect = props.onSelect;
    return null;
  },
}));

// Twelve rows, so a selection spans rows on both sides of 10
const TABLE: TableType = [
  {
    name: "Row",
    type: "int",
    values: Array.from({ length: 12 }, (_, i) => i),
  },
];

const row = (r: number): CoordinateRange => ({
  startRow: r,
  endRow: r,
  startCol: 0,
  endCol: 0,
});

// The Selected Coordinates output that holds these ranges
function coordinates(ranges: CoordinateRange[]): TableType {
  return [
    { type: "int", name: "Start Row", values: ranges.map((r) => r.startRow) },
    { type: "int", name: "Start Col", values: ranges.map((r) => r.startCol) },
    { type: "int", name: "End Row", values: ranges.map((r) => r.endRow) },
    { type: "int", name: "End Col", values: ranges.map((r) => r.endCol) },
  ];
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  drawn.onSelect = undefined;
});

// Draws the widget with these ranges already selected, selects one more, and gives the rows of
// the Selected Values it then outputs
function select(
  selectionMode: string,
  selected: CoordinateRange[],
  range: CoordinateRange,
): unknown[] {
  const onWidgetUpdate = vi.fn();
  act(() =>
    root.render(
      <SeriesTableWidget
        label=""
        disabled={false}
        required={false}
        settings={
          {
            "Column Formats": [["", ""]],
            "Selection Mode": selectionMode,
            "Hide Columns": [],
            CSS: "",
          } as SeriesTableVizWidgetProps["settings"]
        }
        inputs={{ "": TABLE }}
        outputs={{
          "Selected Values": [],
          "Selected Coordinates": coordinates(selected),
        }}
        onWidgetUpdate={onWidgetUpdate}
      />,
    ),
  );
  act(() => drawn.onSelect!(range));
  const outputs = onWidgetUpdate.mock.lastCall![0] as {
    "Selected Values": TableType;
  };
  return outputs["Selected Values"][0]!.values;
}

describe("SeriesTableWidget", () => {
  it("outputs a range across row 10 in row order", () => {
    expect(
      select("range", [], { startRow: 2, endRow: 10, startCol: 0, endCol: 0 }),
    ).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("outputs rows on both sides of 10 in row order", () => {
    expect(select("multiple-rows", [row(11)], row(3))).toEqual([3, 11]);
  });

  it("clears the selection after the render when the Selection Mode changes", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let shown: SeriesTableVizWidgetProps["outputs"] | undefined;
    // A dagboard that holds the widget's outputs in its own state
    function Dagboard({ selectionMode }: { selectionMode: string }) {
      const [outputs, setOutputs] = useState<
        SeriesTableVizWidgetProps["outputs"]
      >({
        "Selected Values": [{ name: "Row", type: "int", values: [3] }],
        "Selected Coordinates": coordinates([row(3)]),
      });
      shown = outputs;
      return (
        <SeriesTableWidget
          label=""
          disabled={false}
          required={false}
          settings={
            {
              "Column Formats": [["", ""]],
              "Selection Mode": selectionMode,
              "Hide Columns": [],
              CSS: "",
            } as SeriesTableVizWidgetProps["settings"]
          }
          inputs={{ "": TABLE }}
          outputs={outputs}
          onWidgetUpdate={setOutputs}
        />
      );
    }
    try {
      act(() => root.render(<Dagboard selectionMode="single-row" />));
      expect(shown!["Selected Values"][0]!.values).toEqual([3]);
      act(() => root.render(<Dagboard selectionMode="cell" />));
      expect(shown!["Selected Values"][0]!.values).toEqual([]);
      expect(shown!["Selected Coordinates"].map((col) => col.values)).toEqual(
        [[], [], [], []],
      );
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
