// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { forwardRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DefaultAppearance } from '../appearance/Appearance.types.ts';
import { renderWithAppearance } from '../appearance/render-with-appearance.tsx';
import AboutContent from './AboutContent.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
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

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

describe('the About dialog', () => {
  it("shows the edition's name and the version", async () => {
    const rendered = await renderWithAppearance(
      <AboutContent version="1.2.3" />,
      { defaults: DEFAULTS }
    );
    unmount = rendered.unmount;

    expect(rendered.container.querySelector('h2')?.textContent).toBe('Edition');
    expect(rendered.container.textContent).toContain('Version: 1.2.3');
    expect(rendered.container.textContent).not.toContain('microQuant');
  });

  it("links the edition's third-party licences, when it gives them", async () => {
    const rendered = await renderWithAppearance(
      <AboutContent version="1.2.3" licenses="/licenses.txt" />,
      { defaults: DEFAULTS }
    );
    unmount = rendered.unmount;

    const link = rendered.container.querySelector('a');
    expect(link?.textContent).toBe('Third-party licences');
    expect(link?.getAttribute('href')).toBe('/licenses.txt');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  it('has no link without them', async () => {
    const rendered = await renderWithAppearance(
      <AboutContent version="1.2.3" />,
      { defaults: DEFAULTS }
    );
    unmount = rendered.unmount;

    expect(rendered.container.querySelector('a')).toBeNull();
  });

  it("draws the logo at a height of its own, not the shell header's, which a shell without a header leaves unset", async () => {
    const rendered = await renderWithAppearance(
      <AboutContent version="1.2.3" />,
      { defaults: DEFAULTS }
    );
    unmount = rendered.unmount;

    const img = rendered.container.querySelector('img')!;
    expect(img.style.height).toBe('calc(2.5rem * var(--mantine-scale))');
    expect(img.style.width).toBe('auto');
  });
});
