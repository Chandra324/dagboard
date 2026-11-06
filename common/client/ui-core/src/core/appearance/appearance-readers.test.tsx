// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from 'react';
import { useMantineTheme, type MantineTheme } from '@mantine/core';
import type { AppearanceJson } from '@microquant/contracts/shared/settings';
import { DEFAULT_PRIMARY_COLOR } from '@microquant/ui-kit/core/utils/constants.ts';
import {
  type ChartOptions,
  useChartTheme,
} from '@microquant/widgets/shared/chart-theme.ts';
import { normalColorPalette } from '@microquant/widgets/shared/utils/colors-util.ts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import MainLogo from '../layouts/main-layout/header/MainLogo.tsx';
import { DocumentTitleSyncronizer } from '../overlays/DocumentTitleSyncronizer.tsx';
import useLayoutStore from '../hooks/useLayoutStore.ts';
import type { DefaultAppearance } from './Appearance.types.ts';
import { renderWithAppearance } from './render-with-appearance.tsx';

// An edition's appearance, with the settings these readers use
const DEFAULTS: DefaultAppearance = {
  fields: [
    {
      label: 'Name',
      name: 'name',
      type: 'str',
      container: 'scalar',
      validation: undefined,
      defaultValue: 'Edition',
      template: { 'branding.name': '$val' },
    },
    {
      label: 'Logo',
      name: 'darkModeLogov2',
      type: 'bytes',
      container: 'scalar',
      validation: undefined,
      defaultValue: null,
      template: { 'branding.logo.dark': '$val' },
    },
    {
      label: 'Logo',
      name: 'lightModeLogov2',
      type: 'bytes',
      container: 'scalar',
      validation: undefined,
      defaultValue: null,
      template: { 'branding.logo.light': '$val' },
    },
    {
      label: 'Primary Color',
      name: 'primaryColor',
      type: 'color',
      container: 'scalar',
      validation: undefined,
      defaultValue: '#228be6',
      template: { 'theme.colors.customPrimary': 'normalColorPalette($val)' },
    },
    {
      label: 'Chart Colors',
      name: 'graphColors',
      type: 'color',
      container: 'array',
      validation: undefined,
      defaultValue: ['#000000'],
      template: { 'dashboard-theme.colors': '$val' },
    },
  ],
  branding: {
    name: 'The Edition',
    title: 'Edition Studio',
    logo: { light: '/edition-light.svg', dark: '/edition-dark.svg' },
  },
};

const APPEARANCE: AppearanceJson = {
  styles: {
    name: 'Acme',
    lightModeLogov2: { typeRef: 'image/png', value: 'bGlnaHQ=' },
    darkModeLogov2: { typeRef: 'image/png', value: 'ZGFyaw==' },
    primaryColor: '#ff0000',
    graphColors: ['#111111', '#222222'],
  },
};

let mantine: MantineTheme | undefined;
let charts: ChartOptions | undefined;

function Readers() {
  mantine = useMantineTheme();
  charts = useChartTheme().withoutColorAxis;
  return (
    <>
      <MainLogo />
      <DocumentTitleSyncronizer />
    </>
  );
}

let unmount: (() => void) | undefined;

async function render(
  appearance: AppearanceJson | undefined,
  colorScheme: 'light' | 'dark' = 'light'
) {
  const rendered = await renderWithAppearance(<Readers />, {
    defaults: DEFAULTS,
    appearance,
    colorScheme,
  });
  unmount = rendered.unmount;
  return rendered.container.querySelector('img')!;
}

afterEach(() => {
  unmount?.();
  unmount = undefined;
  mantine = undefined;
  charts = undefined;
  vi.restoreAllMocks();
});

describe('shared code with a stored appearance', () => {
  it("takes Mantine's primary color from it", async () => {
    await render(APPEARANCE);

    expect(mantine?.primaryColor).toBe('customPrimary');
    expect(mantine?.colors.customPrimary).toEqual(
      normalColorPalette('#ff0000')
    );
  });

  it("takes the charts' colors from it", async () => {
    await render(APPEARANCE);

    expect(charts?.colors).toEqual(['#111111', '#222222']);
  });

  it("shows its logo for the color scheme, and its name, in the header's logo", async () => {
    const light = await render(APPEARANCE);
    expect(light.getAttribute('src')).toBe('data:image/png;base64,bGlnaHQ=');
    expect(light.getAttribute('alt')).toBe('Acme');
    unmount?.();

    const dark = await render(APPEARANCE, 'dark');
    expect(dark.getAttribute('src')).toBe('data:image/png;base64,ZGFyaw==');
  });

  it('names the page after it', async () => {
    await render(APPEARANCE);

    expect(document.title).toBe('Acme');
  });

  it("names the page open before it, once where the page's name says it already", async () => {
    await render(APPEARANCE);

    act(() => useLayoutStore.getState().setPageTitle('Prices'));
    expect(document.title).toBe('Prices · Acme');
    act(() => useLayoutStore.getState().setPageTitle('About Acme'));
    expect(document.title).toBe('About Acme');
    act(() => useLayoutStore.getState().setPageTitle(''));
    expect(document.title).toBe('Acme');
  });

  it('leaves out a setting it lacks, as one added since it was saved, so the theme keeps its own default', async () => {
    // The primary color's template calls normalColorPalette, which a missing value would throw in
    await render({ styles: { name: 'Acme' } });

    expect(mantine?.colors.customPrimary).toEqual(
      normalColorPalette(DEFAULT_PRIMARY_COLOR)
    );
    expect(charts?.colors).toBeUndefined();
  });

  it("shows the edition's branding where it has none", async () => {
    const logo = await render({ styles: { primaryColor: '#ff0000' } });

    expect(logo.getAttribute('src')).toBe('/edition-light.svg');
    expect(logo.getAttribute('alt')).toBe('The Edition');
    expect(document.title).toBe('Edition Studio');
  });
});

describe('shared code with no stored appearance', () => {
  it("uses the edition's defaults", async () => {
    const logo = await render(undefined);

    expect(mantine?.colors.customPrimary).toEqual(
      normalColorPalette('#228be6')
    );
    expect(charts?.colors).toEqual(['#000000']);
    expect(logo.getAttribute('src')).toBe('/edition-light.svg');
    expect(logo.getAttribute('alt')).toBe('Edition');
    expect(document.title).toBe('Edition');
  });
});
