// @vitest-environment jsdom
// What an AI client's frame shows where it can't run bricks: in the client's theme, which it
// follows when the client changes it.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HostContext } from '../src/mcp-app/bridge.ts';
import { CantRunFrame } from '../src/mcp-app/CantRunHere.tsx';
import { createCalls } from '../src/mcp-app/runner.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("follows the client's theme as the client changes it", () => {
  let context: HostContext = { theme: 'light' };
  const listeners = new Set<(context: HostContext) => void>();
  const bridge = {
    host: { name: 'Claude' },
    context: () => context,
    onContextChanged: (listener: (context: HostContext) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    openLink: vi.fn(async () => undefined),
  };
  const calls = createCalls({ operations: { run: vi.fn() }, navigate: vi.fn(), ran: { has: () => false, add: () => {} } });
  act(() => root.render(<CantRunFrame calls={calls} bridge={bridge} />));
  const shown = () => container.querySelector<HTMLElement>('[role="status"]')!.style.colorScheme;
  expect(shown()).toBe('light');

  context = { ...context, theme: 'dark' };
  act(() => listeners.forEach((listener) => listener(context)));

  expect(shown()).toBe('dark');
});
