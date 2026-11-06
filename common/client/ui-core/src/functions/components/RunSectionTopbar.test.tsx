// @vitest-environment jsdom
// The brick page's run bar: its button is Stop while a run goes, and Stop stays enabled whatever
// would keep Run disabled, such as code that is being checked or has an error.
import { act } from "react";
import { MantineProvider } from "@mantine/core";
import { emotionTransform, MantineEmotionProvider } from "@mantine/emotion";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RunSectionTopbar } from "./RunSectionTopbar.tsx";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const DISABLED = { isDisabled: true, reasons: ["Code contains errors"] };
const ENABLED = { isDisabled: false, reasons: [] };

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  // Mantine reads the preferred color scheme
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

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderBar(
  isComputing: boolean,
  handlers = { run: vi.fn(), abort: vi.fn() },
) {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <RunSectionTopbar
            namedValues={[]}
            runBtnState={DISABLED}
            handleRun={handlers.run}
            handleAbort={handlers.abort}
            isComputing={isComputing}
            fnId="_private/double"
            isSaving={false}
            saveBtnState={ENABLED}
            handleSave={vi.fn()}
            isDeleting={false}
            deleteBtnState={ENABLED}
            handleDelete={vi.fn()}
          />
        </MantineEmotionProvider>
      </MantineProvider>,
    ),
  );
  return handlers;
}

const runButton = () =>
  container.querySelector<HTMLButtonElement>('[data-tour="function-run"]')!;

describe("the brick page run bar", () => {
  it("keeps Run disabled for its reasons", () => {
    renderBar(false);
    expect(runButton().textContent).toContain("Run");
    expect(runButton().disabled).toBe(true);
  });

  it("keeps Stop enabled during a run while Run would be disabled", () => {
    const handlers = renderBar(true);
    expect(runButton().textContent).toContain("Stop");
    expect(runButton().disabled).toBe(false);
    act(() => runButton().click());
    expect(handlers.abort).toHaveBeenCalledOnce();
    expect(handlers.run).not.toHaveBeenCalled();
  });
});
