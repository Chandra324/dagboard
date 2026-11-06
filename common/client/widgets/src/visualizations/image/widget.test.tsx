// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from "react";
import { MantineProvider } from "@mantine/core";
import de from "@microquant/model/core/i18n/catalogs/de.json";
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
} from "@microquant/model/core/i18n/locale";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ImageVizWidgetProps } from "./config.ts";
import ImageWidget from "./widget.tsx";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// A 1×1 PNG
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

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

function draw(label: string, value = PNG) {
  act(() =>
    root.render(
      <MantineProvider>
        <ImageWidget
          label={label}
          disabled={false}
          required={false}
          settings={
            {
              CSS: "",
              "Image Fit": "contain",
              "Image Height": "100%",
              "Image Width": "100%",
            } as ImageVizWidgetProps["settings"]
          }
          inputs={{ "": { typeRef: "image/png", value } }}
          outputs={{}}
          onWidgetUpdate={() => {}}
        />
      </MantineProvider>,
    ),
  );
}

describe("ImageWidget", () => {
  it("describes the image by the widget's label", () => {
    draw("Sales by region");
    expect(container.querySelector("img")!.alt).toBe("Sales by region");
  });

  it("describes an image without a label as an image", () => {
    draw("");
    expect(container.querySelector("img")!.alt).toBe("Image");
    draw("  ");
    expect(container.querySelector("img")!.alt).toBe("Image");
  });

  it("describes it in the app's language", async () => {
    addLanguage("de", async () => ({ catalog: de }));
    await chooseLocale({ ...ENGLISH, language: "de" });
    draw("");
    expect(container.querySelector("img")!.alt).toBe("Bild");
    act(() =>
      container.querySelector("img")!.dispatchEvent(new Event("error")),
    );
    expect(container.querySelector("p")!.textContent).toBe("Das Bild konnte nicht geladen werden");
  });

  it("says when the image didn't load, and tries a new value again", () => {
    draw("Logo", "bm90IGFuIGltYWdl");
    act(() =>
      container.querySelector("img")!.dispatchEvent(new Event("error")),
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("p")!.textContent).toBe("Couldn't load the image");
    draw("Logo");
    expect(container.querySelector("img")!.alt).toBe("Logo");
  });
});
