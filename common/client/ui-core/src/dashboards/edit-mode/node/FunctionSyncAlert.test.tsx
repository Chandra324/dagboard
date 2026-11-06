// @vitest-environment jsdom
// The node editor's alert for a function node that the check found out of sync with its brick:
// a brick that's gone says so, with nothing to apply, and a changed one offers the fix.
import { act, forwardRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import useDashboardStore from '../../hooks/useDashboardStore.ts';
import FunctionSyncAlert from './FunctionSyncAlert.tsx';

// What the brick catalogue answers for the node's brick
const brick = vi.hoisted(() => ({
  info: undefined as { metadata?: FunctionMetadataJson } | undefined,
  status: 'error' as 'pending' | 'error' | 'success',
}));
vi.mock('../../../functions/hooks/useFunctionInfo.ts', () => ({
  default: () => ({ data: brick.info, status: brick.status }),
}));
// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon({ icon }: { icon: string }, _ref) {
    return <svg data-iconify={icon} />;
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no matchMedia, which Mantine reads for the color scheme
window.matchMedia = (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  brick.info = undefined;
  brick.status = 'error';
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  act(() => useDashboardStore.getState().setFunctionErrors({}));
});

const render = (onSync = vi.fn()) => {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <FunctionSyncAlert functionName="_private/fit" nodeId={1} onSync={onSync} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return onSync;
};

it('says a brick that no longer exists is gone, with no fix to apply', () => {
  act(() =>
    useDashboardStore
      .getState()
      .setFunctionErrors({ 1: 'Logic Brick "fit" no longer exists' }, { 1: true })
  );
  render();
  expect(container.textContent).toContain('Logic Brick not found');
  expect(container.textContent).toContain('Logic Brick "fit" no longer exists');
  expect(container.textContent).not.toContain('out of sync');
  expect(container.querySelector('button')).toBeNull();
});

it("says a brick whose inputs changed is out of sync, and applies the brick's slots", () => {
  brick.status = 'success';
  brick.info = {
    metadata: {
      inputs: [{ name: 'window', spec: { dataType: { scalar: 'INT' } } }],
      outputs: [{ name: 'fit', dataType: { scalar: 'FLOAT' } }],
    },
  };
  act(() =>
    useDashboardStore
      .getState()
      .setFunctionErrors({ 1: 'Logic Brick "fit" inputs have changed' })
  );
  const onSync = render();
  expect(container.textContent).toContain('Logic Brick is out of sync');
  const fix = container.querySelector('button')!;
  expect(fix.textContent).toBe('Apply Fix');
  act(() => fix.click());
  expect(onSync).toHaveBeenCalledWith(
    [{ name: 'window', spec: { dataType: { scalar: 'INT' }, defaultValue: undefined, fixture: undefined } }],
    [{ name: 'fit', dataType: { scalar: 'FLOAT' } }]
  );
});

it("offers no fix while the changed brick's API can't be read", () => {
  act(() =>
    useDashboardStore
      .getState()
      .setFunctionErrors({ 1: 'Logic Brick "fit" inputs have changed' })
  );
  render();
  expect(container.textContent).toContain('Logic Brick is out of sync');
  expect(container.querySelector('button')!.disabled).toBe(true);
});
