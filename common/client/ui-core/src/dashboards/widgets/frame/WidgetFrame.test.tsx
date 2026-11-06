// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read. It doesn't load the frame's
// document, so the tests fire its load event, and answer as the widget would on the port it gets.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { addLanguage, chooseLocale, ENGLISH, PSEUDO_LOCALE } from '@microquant/model/core/i18n/locale';
import { pseudoLocalize } from '@microquant/model/core/i18n/pseudo';
import type {
  WidgetConfig,
  WidgetProps,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ShellSlotsProvider,
  type ShellSlots,
} from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { framedWidget } from './framedWidget.tsx';
import { stopText, WidgetFrame } from './WidgetFrame.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const PACKAGE: WidgetPackage = {
  manifest: {
    manifestVersion: 1,
    name: '@example/symbol',
    version: '1.0.0',
    license: 'MIT',
    repository: 'https://example.com/symbol',
    script: 'widget.js',
    stylesheet: 'widget.css',
    widget: {
      kind: 'input',
      subType: 'Symbol Input',
      icon: 'tabler:typography',
      inputs: [],
      outputs: [
        { name: '', type: 'str', container: 'scalar', defaultValue: '' },
      ],
      settings: [{ name: 'CSS', type: 'css', container: 'scalar' }],
    },
  },
  script: 'widget()',
  stylesheet: 'p{}',
};

const CONFIG = PACKAGE.manifest.widget as unknown as WidgetConfig;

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
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const tick = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));

/** The widget in its frame, with the edition's slots: by default, its frame file. */
async function renderFrame(
  slots: ShellSlots = { widgetFrame: '/widget-frame.html' }
) {
  const onWidgetUpdate = vi.fn();
  const props = {
    label: 'Symbol',
    disabled: false,
    required: true,
    settings: { CSS: 'p { color: red; }' },
    inputs: {},
    outputs: { '': 'AAPL' },
    onWidgetUpdate,
  } as unknown as WidgetProps<WidgetConfig>;
  await act(async () => {
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <ShellSlotsProvider slots={slots}>
            <WidgetFrame {...props} pkg={PACKAGE} config={CONFIG} />
          </ShellSlotsProvider>
        </MantineEmotionProvider>
      </MantineProvider>
    );
  });
  return { onWidgetUpdate };
}

const frameOf = () => container.querySelector('iframe');

/** The frame's document loads: the widget gets its port, says it's ready, and keeps what it's sent. */
async function startWidget() {
  const iframe = frameOf()!;
  const posted =
    vi.fn<
      (message: unknown, targetOrigin: string, transfer: Transferable[]) => void
    >();
  iframe.contentWindow!.postMessage =
    posted as unknown as Window['postMessage'];
  iframe.dispatchEvent(new Event('load'));
  const port = (posted.mock.calls[0]?.[2] as MessagePort[])[0]!;
  const received: { type: string; [key: string]: unknown }[] = [];
  port.onmessage = (event: MessageEvent) => received.push(event.data);
  port.postMessage({ type: 'ready', protocol: 1 });
  await tick();
  const post = async (message: unknown) => {
    port.postMessage(message);
    await tick();
  };
  return { load: posted.mock.calls[0]![0], received, post };
}

describe("an outside widget's frame", () => {
  it("frames the widget, sandboxed, from the edition's frame file, and gives it its package", async () => {
    await renderFrame();

    const iframe = frameOf()!;
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(iframe.getAttribute('src')).toBe('/widget-frame.html');
    expect(
      iframe.closest('[data-widget-frame]')?.getAttribute('data-widget-frame')
    ).toBe('Symbol Input');
    const { load } = await startWidget();
    expect(load).toMatchObject({ script: 'widget()', stylesheet: 'p{}' });
  });

  it('gives a ready widget only its slot, with its values in the wire format, and the theme', async () => {
    await renderFrame();
    const { received } = await startWidget();

    expect(received.map((message) => message.type)).toEqual(['theme', 'props']);
    expect(received[0]?.theme).toMatchObject({ colorScheme: 'light' });
    expect(received[1]?.props).toEqual({
      label: 'Symbol',
      disabled: false,
      required: true,
      settings: { CSS: 'p { color: red; }' },
      inputs: {},
      outputs: { '': { scalar: { string: 'AAPL' } } },
    });
  });

  it('gives an update to the dagboard as values of its outputs', async () => {
    const { onWidgetUpdate } = await renderFrame();
    const { post } = await startWidget();

    await post({
      type: 'update',
      outputs: { '': { scalar: { string: 'MSFT' } } },
    });
    expect(onWidgetUpdate).toHaveBeenCalledWith({ '': 'MSFT' });
  });

  it("refuses an output the widget doesn't have, or a value of another type", async () => {
    const { onWidgetUpdate } = await renderFrame();
    const { post } = await startWidget();

    await post({
      type: 'update',
      outputs: { x: { scalar: { string: 'MSFT' } } },
    });
    await post({ type: 'update', outputs: { '': { scalar: { int: '3' } } } });
    await post({ type: 'update', outputs: { '': 'MSFT' } });
    expect(onWidgetUpdate).not.toHaveBeenCalled();
  });

  it('takes the height an input posts', async () => {
    await renderFrame();
    const { post } = await startWidget();

    await post({ type: 'height', height: 80 });
    expect(
      (container.querySelector('[data-widget-frame]') as HTMLElement).style
        .height
    ).toBe('80px');
  });

  it('stops a widget that fails, says why, and frames it anew on Restart', async () => {
    await renderFrame();
    const { post } = await startWidget();

    await post({ type: 'error', message: 'Nothing to draw' });
    expect(frameOf()).toBeNull();
    expect(container.textContent).toContain('Symbol Input');
    expect(container.textContent).toContain('Nothing to draw');

    const restart = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Restart'
    )!;
    await act(async () => restart.click());
    expect(frameOf()?.getAttribute('src')).toBe('/widget-frame.html');
    const { received } = await startWidget();
    expect(received.map((message) => message.type)).toEqual(['theme', 'props']);
  });

  it("says why it stopped in the app's language, and a widget's own message as written", async () => {
    addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));
    await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
    try {
      await renderFrame();
      const { post } = await startWidget();
      await post({ type: 'error', message: "The widget's script didn't load" });
      expect(container.textContent).not.toContain("The widget's script didn't load");
      expect(container.textContent).toContain(stopText({ kind: 'script-not-loaded' }));
      expect(stopText({ kind: 'script-not-loaded' })).toMatch(/^\[.+~+\]$/);
      for (const kind of ['not-started', 'left-frame', 'no-frame', 'script-failed', 'code-failed'] as const) {
        expect(stopText({ kind })).toMatch(/^\[.+~+\]$/);
      }
      expect(stopText({ kind: 'version', version: 2 })).toMatch(/^\[.+ 2 .+~+\]$/);
      expect(stopText({ kind: 'failed', message: 'Nothing to draw' })).toBe('Nothing to draw');
      expect(stopText({ kind: 'failed', message: '' })).toMatch(/^\[.+~+\]$/);
    } finally {
      await chooseLocale(ENGLISH);
    }
  });

  it("says outside widgets can't run in an edition with no frame file", async () => {
    await renderFrame({});

    expect(frameOf()).toBeNull();
    expect(container.textContent).toContain(
      "Outside widgets can't run in this app."
    );
    expect(container.textContent).not.toContain('Restart');
  });
});

describe('the widget of an outside package', () => {
  it("takes its manifest's widget as its config", () => {
    expect(framedWidget(PACKAGE).config).toBe(PACKAGE.manifest.widget);
  });

  it("refuses a package whose manifest isn't valid, or whose stylesheet is missing", () => {
    const { script: _, ...noScript } = PACKAGE.manifest;
    expect(() =>
      framedWidget({
        ...PACKAGE,
        manifest: noScript as WidgetPackage['manifest'],
      })
    ).toThrow(/@example\/symbol isn't a valid widget package: .*script/);
    expect(() => framedWidget({ ...PACKAGE, stylesheet: undefined })).toThrow(
      "@example/symbol's stylesheet and its manifest's don't agree"
    );
  });
});
