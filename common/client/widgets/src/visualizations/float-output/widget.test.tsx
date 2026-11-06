// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from "react";
import { MantineProvider } from "@mantine/core";
import { chooseLocale, ENGLISH } from "@microquant/model/core/i18n/locale";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FloatVizWidgetProps } from "./config.ts";
import FloatOutputWidget from "./widget.tsx";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  await chooseLocale(ENGLISH);
});

// Draws the widget with this value and Number Format, and gives the text it shows
function draw(value: number | null | undefined, format: string): string {
  act(() =>
    root.render(
      <MantineProvider>
        <FloatOutputWidget
          label=""
          disabled={false}
          required={false}
          settings={{ "Number Format": format } as FloatVizWidgetProps["settings"]}
          inputs={{ "": value as number }}
          outputs={{}}
          onWidgetUpdate={() => {}}
        />
      </MantineProvider>,
    ),
  );
  return container.querySelector("p")!.textContent!;
}

describe("FloatOutputWidget", () => {
  it.each([
    [0, "0%", "0%"],
    [0, "$0,0.00", "$0.00"],
    [0.5, "0%", "50%"],
    [1234.5, "$0,0.00", "$1,234.50"],
  ])("shows %s in %s as %s", (value, format, shown) => {
    expect(draw(value, format)).toBe(shown);
  });

  it("shows NaN when the value is missing", () => {
    expect(draw(null, "0%")).toBe("NaN");
    expect(draw(NaN, "0%")).toBe("NaN");
  });

  it("uses the app's number separators, for zero too", async () => {
    await chooseLocale({ ...ENGLISH, formats: "de-DE" });
    expect(draw(0, "$0,0.00")).toBe("$0,00");
    expect(draw(0, "0%")).toBe("0%");
  });
});
