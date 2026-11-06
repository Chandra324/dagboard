// @vitest-environment jsdom
// A dialog that mounts open gives the focus back to its trigger when it closes: one shown only
// while it's open, which unmounts as it closes, and one whose chunk loads as it first opens, which
// stays mounted after.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Button, MantineProvider, Modal } from '@mantine/core';
import { afterEach, beforeAll, expect, it } from 'vitest';

import { useFocusReturnOnMount } from './useFocusReturnOnMount.ts';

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

const wait = (ms: number) =>
  act(() => new Promise((resolve) => setTimeout(resolve, ms)));

const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (one) => one.textContent === name
  )!;

interface DialogProps {
  opened?: boolean;
  onClose: () => void;
}

function TrustModal({ opened = true, onClose }: DialogProps) {
  return (
    <Modal opened={opened} onClose={onClose} title="Trust" transitionProps={{ duration: 0 }}>
      <Button>Trust</Button>
    </Modal>
  );
}

function Dialog(props: DialogProps) {
  useFocusReturnOnMount(props.opened);
  return <TrustModal {...props} />;
}

/** Shown only while it's open, as the source and library dialogs are. */
function ShownWhileOpen({ returns }: { returns: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      {open &&
        (returns ? (
          <Dialog onClose={() => setOpen(false)} />
        ) : (
          <TrustModal onClose={() => setOpen(false)} />
        ))}
    </>
  );
}

/** Mounted as it first opens and kept after, as Make's dialog is. */
function KeptOnceOpened() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          setUsed(true);
        }}
      >
        Open
      </Button>
      {used && <Dialog opened={open} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Opens the dialog from its button, closes it with Escape, and gives what has the focus then. */
async function openAndClose(): Promise<Element | null> {
  const opener = button('Open');
  act(() => opener.focus());
  act(() => opener.click());
  await wait(30);
  expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
  act(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
  });
  await wait(50);
  return document.activeElement;
}

function render(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<MantineProvider>{node}</MantineProvider>));
}

it('gives the focus back from a dialog shown only while open, which Mantine alone drops', async () => {
  render(<ShownWhileOpen returns={false} />);
  expect(await openAndClose()).toBe(document.body);
  act(() => root?.unmount());
  document.body.innerHTML = '';

  render(<ShownWhileOpen returns />);
  expect(await openAndClose()).toBe(button('Open'));
});

it('gives the focus back the first time a dialog kept once opened closes, and Mantine every later time', async () => {
  render(<KeptOnceOpened />);
  expect(await openAndClose()).toBe(button('Open'));
  expect(await openAndClose()).toBe(button('Open'));
});

it('leaves the focus where the user put it after the dialog closed', async () => {
  render(
    <>
      <ShownWhileOpen returns />
      <Button>Elsewhere</Button>
    </>
  );
  const opener = button('Open');
  act(() => opener.focus());
  act(() => opener.click());
  await wait(30);
  act(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
  });
  act(() => button('Elsewhere').focus());
  await wait(50);
  expect(document.activeElement).toBe(button('Elsewhere'));
});
