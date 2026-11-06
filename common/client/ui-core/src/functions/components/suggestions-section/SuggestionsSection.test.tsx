// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act, forwardRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DefaultAppearance } from '../../../core/appearance/Appearance.types.ts';
import { renderWithAppearance } from '../../../core/appearance/render-with-appearance.tsx';
import {
  ShellSlotsProvider,
  type ShellSlots,
} from '../../../core/layouts/main-layout/ShellSlots.tsx';
import SuggestionsSection from './SuggestionsSection.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

// The editor, a stand-in that keeps the props the panel gives it
const editorProps = vi.hoisted(() => ({ last: undefined as Record<string, unknown> | undefined }));
vi.mock('../editor/MonacoEditor.tsx', () => ({
  default: function MonacoEditor(props: Record<string, unknown>) {
    editorProps.last = props;
    return null;
  },
}));

// An edition's appearance, with no settings
const DEFAULTS: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition Studio',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

// An edition whose assistant needs its setup, such as the user's AI key, until `ready`
function needingSetup(ready: boolean): ShellSlots {
  return {
    assistantSetup: {
      useReady: () => ready,
      Setup: () => <p data-testid="setup">Set up AI</p>,
      dialog: { title: 'Set up AI', Form: () => null },
    },
  };
}

async function renderPanel(slots: ShellSlots) {
  const rendered = await renderWithAppearance(
    <ShellSlotsProvider slots={slots}>
      <SuggestionsSection
        suggestionPanelState={{}}
        isFetching={false}
        onApplyCode={vi.fn()}
        onPromptSubmit={vi.fn()}
      />
    </ShellSlotsProvider>,
    { defaults: DEFAULTS }
  );
  unmount = rendered.unmount;
  return rendered.container;
}

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

describe("the brick editor's assistant", () => {
  it("has the edition's name in its placeholder", async () => {
    const rendered = await renderWithAppearance(
      <SuggestionsSection
        suggestionPanelState={null}
        isFetching={false}
        onApplyCode={vi.fn()}
        onPromptSubmit={vi.fn()}
      />,
      { defaults: DEFAULTS }
    );
    unmount = rendered.unmount;

    expect(
      rendered.container.querySelector(
        'input[placeholder="Ask Edition assistant"]'
      )
    ).not.toBeNull();
  });

  it("shows the edition's setup in place of the prompt until the assistant is ready", async () => {
    const container = await renderPanel(needingSetup(false));

    expect(container.querySelector('[data-testid="setup"]')).not.toBeNull();
    expect(container.querySelector('input')).toBeNull();
  });

  it('takes a prompt once the assistant is ready', async () => {
    const container = await renderPanel(needingSetup(true));

    expect(container.querySelector('[data-testid="setup"]')).toBeNull();
    expect(container.querySelector('input')).not.toBeNull();
  });

  it("shows the suggested code in the brick's language, read-only and without a syntax check", async () => {
    const rendered = await renderWithAppearance(
      <SuggestionsSection
        suggestionPanelState={{ prompt: 'squares', response: 'handle <- function() 1' }}
        language="r"
        isFetching={false}
        onApplyCode={vi.fn()}
        onPromptSubmit={vi.fn()}
      />,
      { defaults: DEFAULTS }
    );
    unmount = rendered.unmount;

    expect(editorProps.last).toMatchObject({ code: 'handle <- function() 1', language: 'r', readOnly: true });
    expect(editorProps.last!.functionId).toBeUndefined();
  });

  it('takes a prompt in an edition with no setup, as the multi-user one', async () => {
    const container = await renderPanel({});

    expect(container.querySelector('input')).not.toBeNull();
  });

  describe('its prompt', () => {
    async function renderPrompt(isFetching: boolean) {
      const onPromptSubmit = vi.fn();
      const rendered = await renderWithAppearance(
        <SuggestionsSection
          suggestionPanelState={{}}
          isFetching={isFetching}
          onApplyCode={vi.fn()}
          onPromptSubmit={onPromptSubmit}
        />,
        { defaults: DEFAULTS }
      );
      unmount = rendered.unmount;
      const input = rendered.container.querySelector('input')!;
      const button = rendered.container.querySelector<HTMLButtonElement>(
        'button[aria-label="Submit question"]'
      )!;
      const type = (value: string) =>
        act(async () => {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'value'
          )!.set!.call(input, value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
      const enter = () =>
        act(async () => {
          input.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
          );
        });
      return { onPromptSubmit, input, button, type, enter };
    }

    it('sends nothing for an empty or blank prompt, and sends the prompt trimmed', async () => {
      const { onPromptSubmit, input, button, type, enter } =
        await renderPrompt(false);
      await enter();
      await type('   ');
      expect(button.disabled).toBe(true);
      await enter();
      expect(onPromptSubmit).not.toHaveBeenCalled();

      await type('  double a float ');
      expect(button.disabled).toBe(false);
      await enter();
      expect(onPromptSubmit.mock.calls).toEqual([['double a float']]);
      expect(input.value).toBe('');
    });

    it('sends nothing while a suggestion runs, and keeps the prompt for later', async () => {
      const { onPromptSubmit, input, button, type, enter } =
        await renderPrompt(true);
      await type('triple it');
      expect(button.disabled).toBe(true);
      await enter();
      await act(async () => button.click());
      expect(onPromptSubmit).not.toHaveBeenCalled();
      expect(input.value).toBe('triple it');
    });
  });
});
