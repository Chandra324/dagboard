// @vitest-environment jsdom
// The Dagboards page's tag view, from the appearance an org stored, whose Show Tags it
// replaced, and from the page's toggle.
import { act } from 'react';
import type { AppearanceJson } from '@microquant/contracts/shared/settings';
import { afterEach, describe, expect, it } from 'vitest';

import type { DefaultAppearance } from '../../../../../core/appearance/Appearance.types.ts';
import { renderWithAppearance } from '../../../../../core/appearance/render-with-appearance.tsx';
import {
  resetSessionTagView,
  tagViewOf,
  useDagboardTagView,
  type DagboardTagView,
} from './useDagboardTagView.ts';

// The editions' setting, as their appearance templates have it
const DEFAULTS: DefaultAppearance = {
  fields: [
    {
      label: 'Dagboard Tags',
      name: 'dashboardTags',
      type: 'select',
      container: 'scalar',
      validation: undefined,
      defaultValue: 'chips',
      template: { 'homepage.dashboardTags': '$val' },
    },
  ],
  branding: {
    name: 'Edition',
    title: 'Edition',
    logo: { light: '', dark: '' },
  },
};

let view: DagboardTagView | undefined;
let pick: ((view: 'chips' | 'grouped') => void) | undefined;

function Reader() {
  [view, pick] = useDagboardTagView();
  return null;
}

let unmount: (() => void) | undefined;

async function render(appearance: AppearanceJson | undefined) {
  unmount = (
    await renderWithAppearance(<Reader />, { defaults: DEFAULTS, appearance })
  ).unmount;
}

afterEach(() => {
  unmount?.();
  unmount = undefined;
  view = undefined;
  resetSessionTagView();
});

describe("the tag view from the org's appearance", () => {
  it("is the edition's default, the chips, where nothing is stored", async () => {
    await render(undefined);

    expect(view).toBe('chips');
  });

  it('is the one stored', async () => {
    await render({ styles: { dashboardTags: 'grouped' } });

    expect(view).toBe('grouped');
  });

  it('is the chips for an appearance that showed the tags, and hidden for one that hid them', async () => {
    await render({ styles: { showDashboardCardTags: true } });
    expect(view).toBe('chips');
    unmount!();

    await render({ styles: { showDashboardCardTags: false } });
    expect(view).toBe('hidden');
  });
});

describe("the page's toggle", () => {
  it('picks the view for the session, over the appearance', async () => {
    await render({ styles: { dashboardTags: 'chips' } });

    act(() => pick!('grouped'));
    expect(view).toBe('grouped');
  });

  it('leaves the tags hidden where the appearance hides them', async () => {
    await render({ styles: { dashboardTags: 'hidden' } });

    act(() => pick!('grouped'));
    expect(view).toBe('hidden');
  });
});

it('reads an unknown value as the chips', () => {
  expect(tagViewOf(undefined)).toBe('chips');
  expect(tagViewOf('rows')).toBe('chips');
  expect(tagViewOf('grouped')).toBe('grouped');
});
