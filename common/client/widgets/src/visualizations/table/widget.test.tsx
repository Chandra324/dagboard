// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from "react";
import type { TableType } from "@microquant/model/dashboards/types/LatestWidgetConfig";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CoordinateRange } from "../../shared/custom/CustomTableWidget.tsx";
import {
  SelectionResetsProvider,
  ViewStateKeyProvider,
  selectionKey,
} from "../../shared/view-state.ts";
import type { TableVizWidgetProps } from "./config.ts";
import TableWidget from "./widget.tsx";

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
      <TableWidget
        label=""
        disabled={false}
        required={false}
        settings={
          {
            "Column Formats": [["", ""]],
            "Selection Mode": selectionMode,
            "Hide Columns": [],
            "Heatmap Columns": [],
            "Table-Wide Heatmap Scale": false,
            CSS: "",
          } as TableVizWidgetProps["settings"]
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

describe("TableWidget", () => {
  it("outputs a range across row 10 in row order", () => {
    expect(
      select("range", [], { startRow: 2, endRow: 10, startCol: 0, endCol: 0 }),
    ).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("outputs rows on both sides of 10 in row order", () => {
    expect(select("multiple-rows", [row(11)], row(3))).toEqual([3, 11]);
  });
});

describe("TableWidget's selection, cleared by the dagboard", () => {
  it("clears the highlighted cells with the values, whichever output a brick reads", () => {
    const resets = new Map<string, () => void>();
    for (const output of ["Selected Values", "Selected Coordinates"]) {
      const onWidgetUpdate = vi.fn();
      act(() =>
        root.render(
          <SelectionResetsProvider value={resets}>
            <ViewStateKeyProvider value="4">
              <TableWidget
                label=""
                disabled={false}
                required={false}
                settings={
                  {
                    "Column Formats": [["", ""]],
                    "Selection Mode": "single-row",
                    "Hide Columns": [],
                    "Heatmap Columns": [],
                    "Table-Wide Heatmap Scale": false,
                    CSS: "",
                  } as TableVizWidgetProps["settings"]
                }
                inputs={{ "": TABLE }}
                outputs={{
                  "Selected Values": [{ ...TABLE[0]!, values: [3] }] as TableType,
                  "Selected Coordinates": coordinates([row(3)]),
                }}
                onWidgetUpdate={onWidgetUpdate}
              />
            </ViewStateKeyProvider>
          </SelectionResetsProvider>,
        ),
      );
      act(() => resets.get(selectionKey("4", output))!());
      expect(onWidgetUpdate).toHaveBeenCalledWith({
        "Selected Values": [{ name: "Row", type: "int", values: [] }],
        "Selected Coordinates": coordinates([]),
      });
    }
  });
});

describe("TableWidget's selection, on new data", () => {
  // Draws the widget with row 3 selected, as its outputs hold it, on `table`
  function drawOn(table: TableType, onWidgetUpdate = vi.fn()) {
    act(() =>
      root.render(
        <TableWidget
          label=""
          disabled={false}
          required={false}
          settings={
            {
              "Column Formats": [["", ""]],
              "Selection Mode": "single-row",
              "Hide Columns": [],
              "Heatmap Columns": [],
              "Table-Wide Heatmap Scale": false,
              CSS: "",
            } as TableVizWidgetProps["settings"]
          }
          inputs={{ "": table }}
          outputs={{
            "Selected Values": [{ name: "Row", type: "int", values: [3] }],
            "Selected Coordinates": coordinates([row(3)]),
          }}
          onWidgetUpdate={onWidgetUpdate}
        />,
      ),
    );
    return onWidgetUpdate;
  }

  it("sends nothing while the highlighted row still holds the values sent", () => {
    const onWidgetUpdate = drawOn(TABLE);
    // The same values again, as a run that computed the same table gives them
    drawOn(structuredClone(TABLE), onWidgetUpdate);
    expect(onWidgetUpdate).not.toHaveBeenCalled();
  });

  it("sends the highlighted row's new values when the table's values change", () => {
    const tenfold = [
      { ...TABLE[0]!, values: TABLE[0]!.values.map((v) => (v as number) * 10) },
    ] as TableType;
    const onWidgetUpdate = drawOn(TABLE);
    drawOn(tenfold, onWidgetUpdate);
    expect(onWidgetUpdate).toHaveBeenCalledOnce();
    expect(onWidgetUpdate).toHaveBeenCalledWith({
      "Selected Values": [{ name: "Row", type: "int", values: [30] }],
      "Selected Coordinates": coordinates([row(3)]),
    });
  });

  it("drops a highlighted row that a shorter table no longer has", () => {
    const short = [{ ...TABLE[0]!, values: [0, 1] }] as TableType;
    const onWidgetUpdate = drawOn(short);
    expect(onWidgetUpdate).toHaveBeenCalledWith({
      "Selected Values": [{ name: "Row", type: "int", values: [] }],
      "Selected Coordinates": coordinates([]),
    });
  });
});
