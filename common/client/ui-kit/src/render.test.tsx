// @vitest-environment jsdom
// The package renders in a Mantine app as studio's: React, Mantine and their hooks resolve to one
// copy each, and the components draw what they're given.
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { addCollection } from '@iconify/react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { CommonLoader } from './core/common/common-loaders/CommonLoader.tsx';
import CustomButton from './core/custom/CustomButton.tsx';
import CustomIcon from './core/custom/CustomIcon.tsx';
import CustomSelect from './core/custom/CustomSelect.tsx';
import CustomTextInput from './core/custom/CustomTextInput.tsx';
import { BRICK_COLORS, MQ_ICONS } from './core/icons/brick-icons.ts';
import { BRICK_ICON, DAGBOARD_FUNCTION_ICON, DAGBOARD_INPUT_ICON, DAGBOARD_VIZ_ICON, LINK_BRICK_ICON } from './core/utils/constants.ts';

// The real Iconify, in place of the test setup's, which draws an icon given by name as an empty
// span: these tests draw the mq set's icons by name, from the set added to Iconify, with no load
vi.mock('@iconify/react', async (importOriginal) => importOriginal());

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme and the breakpoints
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
  // nor ResizeObserver, which a select's scroll area reads
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<MantineProvider>{node}</MantineProvider>));
  return container;
};

test('renders a button, a text input and a loader', () => {
  const container = render(
    <>
      <CustomButton>Save</CustomButton>
      <CustomTextInput label="Name" defaultValue="Market Movers" />
      <CommonLoader size={20} color="teal" />
    </>,
  );
  expect(container.querySelector('button')?.textContent).toBe('Save');
  expect(container.querySelector('label')?.textContent).toBe('Name');
  expect(container.querySelector('input')?.value).toBe('Market Movers');
  expect(container.querySelector('svg')?.getAttribute('fill')).toBe('teal');
});

test("a select lists each group's items under its name, and the others first", () => {
  const container = render(
    <CustomSelect
      withoutPortal
      data={[
        { value: 'new', label: 'New Logic Brick' },
        { value: 'double', label: 'double', group: 'Logic Bricks' },
        { value: 'fx_ts', label: 'fx_ts', group: 'Link Bricks' },
        { value: 'currencies', label: 'currencies', group: 'Link Bricks' },
      ]}
    />,
  );
  act(() => container.querySelector('input')!.click());
  const groups = [...container.querySelectorAll('.mantine-Combobox-group')].map((group) => [
    group.querySelector('.mantine-Combobox-groupLabel')?.textContent,
    [...group.querySelectorAll('[role="option"]')].map((option) => option.textContent),
  ]);
  expect(groups).toEqual([
    ['Logic Bricks', ['double']],
    ['Link Bricks', ['fx_ts', 'currencies']],
  ]);
  expect(container.querySelector('[role="listbox"] [role="option"]')?.textContent).toBe('New Logic Brick');
});

test("draws each kind's brick icon by name, once the mq set is added to Iconify, with no fetch", () => {
  const fetches = vi.fn();
  vi.stubGlobal('fetch', fetches);
  // As each edition adds it at start
  expect(addCollection(MQ_ICONS)).toBe(true);
  const container = render(
    <MantineEmotionProvider>
      <CustomIcon icon={DAGBOARD_INPUT_ICON} />
      <CustomIcon icon={DAGBOARD_FUNCTION_ICON} />
      <CustomIcon icon={LINK_BRICK_ICON} size="xs" />
      <CustomIcon icon={DAGBOARD_VIZ_ICON} size="xs" />
    </MantineEmotionProvider>,
  );
  // An svg holding the icon's body, as the DOM writes it
  const drawn = (body: string) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.innerHTML = body;
    return svg.innerHTML;
  };
  expect([DAGBOARD_INPUT_ICON, DAGBOARD_FUNCTION_ICON, LINK_BRICK_ICON, DAGBOARD_VIZ_ICON]).toEqual([
    'mq:input-brick',
    'mq:logic-brick',
    'mq:link-brick',
    'mq:viz-brick',
  ]);
  const bodies = (['input-brick', 'logic-brick', 'link-brick', 'viz-brick'] as const).map((name) => MQ_ICONS.icons[name].body);
  expect([...container.querySelectorAll('svg')].map((svg) => svg.innerHTML)).toEqual(bodies.map(drawn));
  // Four icons, each one stroked path in its kind's colour, else the text colour, and Viz's pupil,
  // with no mask or ids to clash on a page that shows several
  expect(new Set(bodies).size).toBe(4);
  (['input', 'logic', 'link', 'viz'] as const).forEach((kind, i) => {
    const color = `var\\(--mq-${kind}-brick-color, currentColor\\)`;
    const pupil = kind === 'viz' ? `<circle cx="12" cy="13.5" r="1.75" style="fill:${color}"/>` : '';
    expect(bodies[i]).toMatch(
      new RegExp(
        `^<path fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" style="stroke:${color}" d="M[\\d .LCAMZ-]+"/>${pupil}$`,
      ),
    );
  });
  expect(fetches).not.toHaveBeenCalled();
});

test('draws a brick of any kind as the tile alone, with no glyph, in the text colour', () => {
  const fetches = vi.fn();
  vi.stubGlobal('fetch', fetches);
  addCollection(MQ_ICONS);
  const container = render(
    <MantineEmotionProvider>
      <CustomIcon icon={BRICK_ICON} />
    </MantineEmotionProvider>,
  );
  expect(BRICK_ICON).toBe('mq:brick');
  const { body } = MQ_ICONS.icons.brick;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.innerHTML = body;
  expect(container.querySelector('svg')!.innerHTML).toBe(svg.innerHTML);
  // Stroked as the kinds' icons are, with their tile, which each kind's glyph follows
  const tile = /^<path fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" style="stroke:currentColor" d="(M[^M]+Z)"\/>$/.exec(body)?.[1];
  expect(tile).toBeDefined();
  (['input-brick', 'logic-brick', 'link-brick', 'viz-brick'] as const).forEach((name) => expect(MQ_ICONS.icons[name].body).toContain(`d="${tile}M`));
  expect(fetches).not.toHaveBeenCalled();
});

test("gives each kind's brick icon its colour in both schemes, a Link Brick's its own violet", () => {
  expect(BRICK_COLORS).toEqual({
    light: {
      '--mq-input-brick-color': 'var(--mantine-color-orange-7)',
      '--mq-logic-brick-color': 'var(--mantine-color-green-8)',
      '--mq-link-brick-color': 'var(--mantine-color-violet-7)',
      '--mq-viz-brick-color': 'var(--mantine-color-blue-7)',
    },
    dark: {
      '--mq-input-brick-color': 'var(--mantine-color-orange-4)',
      '--mq-logic-brick-color': 'var(--mantine-color-green-4)',
      '--mq-link-brick-color': 'var(--mantine-color-violet-3)',
      '--mq-viz-brick-color': 'var(--mantine-color-blue-3)',
    },
  });
});
