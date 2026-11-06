// @vitest-environment jsdom
// The sign-in page's consent and the local AI's call panel in the pseudo-locale, en-XA:
// their own text is wrapped in t(), so none shows as plain English. What isn't the app's text, such
// as the client's name, the user's email and the titles of the AI's tools, which the model reads
// too, may.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { appOperation, START_IMPORT } from '@microquant/contracts/mcp-app';
import { chooseLocale, ENGLISH, PSEUDO_LOCALE } from '@microquant/model/core/i18n/locale';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { consentView } from '../src/account-sign-in/consent-view.ts';
import { startLocale } from '../src/locale.ts';
import { CallPanel } from '../src/mcp-app/CallPanel.tsx';
import { keptFiles } from '../src/mcp-app/import-files.ts';
import { createCalls, type Calls } from '../src/mcp-app/runner.ts';
import { plainEnglish } from './pseudo.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  startLocale();
});

beforeEach(async () => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  await chooseLocale(ENGLISH);
  localStorage.clear();
});

describe("The sign-in page's consent in the pseudo-locale", () => {
  it('shows no text that t() left out where it offers the ways to sign in', () => {
    consentView(container, '/', vi.fn()).signIn({ redirect: vi.fn(), email: vi.fn(), reset: vi.fn() });
    expect(plainEnglish(container)).toEqual([]);
  });

  it("shows no text that t() left out where it asks for the client's scopes", () => {
    const asked = { client: { name: 'Claude' }, scopes: ['dagboards.read', 'dagboards.write', 'bricks.read'] as const, redirectHost: 'claude.ai', email: 'ada@example.com' };
    consentView(container, '/', vi.fn()).ask({ ...asked, scopes: [...asked.scopes] }, { allow: vi.fn(), deny: vi.fn(), switchAccount: vi.fn() });
    expect(plainEnglish(container)).toEqual([]);
  });
});

describe("The local AI's call panel in the pseudo-locale", () => {
  function setUp(): Calls {
    const run = vi.fn(async (name: string) => ({ output: `${name} output`, isError: false }));
    return createCalls({ operations: { run }, navigate: vi.fn(), ran: { has: () => false, add: () => {} }, kept: keptFiles(undefined) });
  }

  async function draw(calls: Calls) {
    await act(async () =>
      root.render(
        <MantineProvider stylesTransform={emotionTransform}>
          <MantineEmotionProvider>
            <CallPanel calls={calls} host="Claude" />
          </MantineEmotionProvider>
        </MantineProvider>,
      ),
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  }

  /** The plain English in the panel, but for the tools' titles. */
  const appText = (titles: string[]) => plainEnglish(document.body).filter((text) => !titles.includes(text));

  it('shows no text that t() left out where the user picks the files to import', async () => {
    const calls = setUp();
    void calls.tools.call(START_IMPORT, { files: null });
    await draw(calls);
    expect(appText([appOperation(START_IMPORT)!.title])).toEqual([]);
  });

  it('shows no text that t() left out where the user confirms a write', async () => {
    const calls = setUp();
    void calls.tools.call('create_function', { name: 'double', code: 'def handle(x): return 2 * x\n' });
    await draw(calls);
    expect(appText([appOperation('create_function')!.title])).toEqual([]);
  });
});
