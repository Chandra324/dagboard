// @vitest-environment jsdom
// A dialog opened from a menu gives the focus back to the menu's target when it closes.
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Button, MantineProvider, Menu } from '@mantine/core';
import { modals, ModalsProvider } from '@mantine/modals';
import { afterEach, beforeAll, expect, it } from 'vitest';

import { focusTargetOnItem } from './menu-focus.ts';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme and reduced motion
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
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function More({ withHandler }: { withHandler: boolean }) {
  const target = useRef<HTMLButtonElement>(null);
  return (
    <Menu transitionProps={{ duration: 0 }}>
      <Menu.Target>
        <Button ref={target}>More</Button>
      </Menu.Target>
      <Menu.Dropdown
        onClickCapture={withHandler ? focusTargetOnItem(target) : undefined}
      >
        <Menu.Item
          onClick={() =>
            modals.open({
              title: 'Dagboard settings',
              transitionProps: { duration: 0 },
              children: <input aria-label="Name" />,
            })
          }
        >
          Dagboard settings…
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

const wait = (ms: number) =>
  act(() => new Promise((resolve) => setTimeout(resolve, ms)));

const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (one) => one.textContent === name
  )!;

/** Opens the dialog from the menu, closes it with Escape, and gives what has the focus then. */
async function openAndClose(withHandler: boolean) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <ModalsProvider>
          <More withHandler={withHandler} />
        </ModalsProvider>
      </MantineProvider>
    )
  );
  const more = button('More');
  more.focus();
  act(() => more.click());
  await wait(20);
  const item = button('Dagboard settings…');
  item.focus();
  act(() => item.click());
  await wait(50);
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
  });
  await wait(50);
  return { focused: document.activeElement, more: button('More') };
}

it('gives the focus back to the target once the dialog closes', async () => {
  const { focused, more } = await openAndClose(true);
  expect(focused).toBe(more);
});

it('drops it to the page without the handler, as it did', async () => {
  const { focused } = await openAndClose(false);
  expect(focused).toBe(document.body);
});
