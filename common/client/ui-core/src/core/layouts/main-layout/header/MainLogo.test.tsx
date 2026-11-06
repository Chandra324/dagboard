// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import type { DefaultAppearance } from '../../../appearance/Appearance.types.ts';
import { renderWithAppearance } from '../../../appearance/render-with-appearance.tsx';
import MainLogo from './MainLogo.tsx';

const DEFAULTS: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'The Edition',
    title: 'Edition Studio',
    logo: { light: '/edition-light.svg', dark: '/edition-dark.svg' },
  },
};

let unmount: (() => void) | undefined;

async function logo(ui: ReactNode): Promise<HTMLImageElement> {
  const rendered = await renderWithAppearance(ui, { defaults: DEFAULTS });
  unmount = rendered.unmount;
  return rendered.container.querySelector('img')!;
}

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

// WebKit takes min-width: fit-content for an image's natural width, so a logo that has it spills
// out of a header drawn smaller than that
describe('MainLogo', () => {
  it("is sized by the header's height when given none, with its width from its proportions", async () => {
    const img = await logo(<MainLogo />);

    expect(img.style.height).toContain('--app-shell-header-height');
    expect(img.style.width).toBe('auto');
    expect(img.style.minWidth).toBe('');
    expect(img.style.flexShrink).toBe('0');
  });

  it('is sized by the height it is given, with its width from its proportions', async () => {
    const img = await logo(<MainLogo h={28} />);

    expect(img.style.height).toBe('calc(1.75rem * var(--mantine-scale))');
    expect(img.style.width).toBe('auto');
    expect(img.style.minWidth).toBe('');
    expect(img.style.flexShrink).toBe('0');
  });

  it('keeps a width it is given', async () => {
    const img = await logo(<MainLogo h={100} w={100} />);

    expect(img.style.width).toBe('calc(6.25rem * var(--mantine-scale))');
    expect(img.style.minWidth).toBe('');
  });
});
