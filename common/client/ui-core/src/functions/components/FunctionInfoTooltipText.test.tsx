// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { afterEach, describe, expect, it } from 'vitest';
import { PRIVATE_BUCKET, ROOT_ORG } from '@microquant/contracts/names';

import type { DefaultAppearance } from '../../core/appearance/Appearance.types.ts';
import { renderWithAppearance } from '../../core/appearance/render-with-appearance.tsx';
import type { FunctionInfo } from '../utils/fn-utils.ts';
import { FunctionInfoTooltipText } from './FunctionInfoTooltipText.tsx';

const DEFAULTS: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition Studio',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

const LIBRARY_BRICK: FunctionInfo = {
  type: 'permanent',
  org: ROOT_ORG,
  bucket: 'lib',
  environment: 'brickutils',
  name: 'txt.uppercase',
};
const PRIVATE_BRICK: FunctionInfo = {
  type: 'private',
  org: ROOT_ORG,
  bucket: PRIVATE_BUCKET,
  name: 'double',
};
const ORG_BRICK: FunctionInfo = {
  type: 'temporary',
  org: 'acme',
  bucket: 'shared',
  name: 'math.sqrt',
};
const SOURCE_BRICK: FunctionInfo = {
  type: 'source',
  org: ROOT_ORG,
  bucket: 'github.com/acme/rates',
  name: 'fx.convert',
};
const REPO_BRICK: FunctionInfo = {
  type: 'permanent',
  org: 'acme',
  bucket: 'shared',
  environment: 'prod',
  name: 'math.sqrt',
};

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

/** The text shown beside `fnInfo`. */
async function originOf(fnInfo: FunctionInfo) {
  const rendered = await renderWithAppearance(
    <span data-origin>
      <FunctionInfoTooltipText fnInfo={fnInfo} />
    </span>,
    { defaults: DEFAULTS }
  );
  unmount = rendered.unmount;
  return rendered.container.querySelector('[data-origin]')?.textContent;
}

describe('where a function comes from, beside it in the lists', () => {
  it("is a built-in's official namespace and library", async () => {
    expect(await originOf(LIBRARY_BRICK)).toBe('microquant · brickutils');
  });

  it("is Your bricks for the user's own, as Search's list names them", async () => {
    expect(await originOf(PRIVATE_BRICK)).toBe('Your bricks');
  });

  it("is a source's name, its namespace, in the single-user edition", async () => {
    expect(await originOf(SOURCE_BRICK)).toBe('github.com/acme/rates');
    expect(await originOf({ ...SOURCE_BRICK, bucket: 'rates' })).toBe('rates');
  });

  it("is an org's bucket, by name, in both editions", async () => {
    expect(await originOf(ORG_BRICK)).toBe('acme · shared');
    expect(await originOf(REPO_BRICK)).toBe('acme · shared · prod');
  });
});
