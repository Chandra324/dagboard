// @vitest-environment jsdom
// The notice when the site's server doesn't send the app's headers: one notice, however
// often the window finds it, which says the site isn't set up to run bricks and links to the
// hosting docs.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { Notifications, notifications } from '@mantine/notifications';
import { expect, it, vi } from 'vitest';
import { HOSTING_DOCS, showHostingNotice } from '../src/hosting-notice.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("says once that the site isn't set up to run bricks, with a link to the hosting docs", async () => {
  // Mantine reads the color scheme
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener: () => {}, removeEventListener: () => {} }));
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  await act(async () => {
    root.render(<MantineProvider><Notifications /></MantineProvider>);
  });
  const text = "This site isn't set up to run bricks: its server doesn't send the headers dagboard.ai needs.";

  await act(() => showHostingNotice());
  await act(() => showHostingNotice());
  expect(document.body.textContent).toContain(text);
  expect(document.body.textContent!.split(text)).toHaveLength(2);
  const links = [...document.querySelectorAll('a')].filter((link) => link.textContent === 'How to host it');
  expect(links.map((link) => link.href)).toEqual([HOSTING_DOCS]);
  expect(HOSTING_DOCS).toMatch(/README\.md#hosting-it$/);

  act(() => notifications.clean());
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
