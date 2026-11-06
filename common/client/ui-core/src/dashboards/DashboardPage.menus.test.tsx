// @vitest-environment jsdom
// A dagboard's ⋯ menus: each ⋯ opens a menu of its thing's actions, named by it, a widget's
// pencil edits it in one click, and the dagboard's settings are in the toolbar's ⋯.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  container,
  isDirty,
  openPage,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import settingsAndLayouts from '@microquant/model/dashboards/utils/converters/dashboard-converter/mocks/lossless/settings-and-layouts.json';
import { afterEach, describe, expect, it } from 'vitest';

import useLayoutStore from '../core/hooks/useLayoutStore.ts';

describe("a dagboard's ⋯ menus", () => {
  afterEach(() => {
    act(() => modals.closeAll());
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
  });

  const named = (label: string) =>
    document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  const tour = (id: string) =>
    document.querySelector<HTMLElement>(`[data-tour='${id}']`);
  // The open menu's items, as it lists them
  const items = () =>
    [
      ...document.querySelectorAll<HTMLElement>(
        "[role='menu'] [role='menuitem']"
      ),
    ].map((item) => item.textContent);
  const item = (title: string) =>
    [
      ...document.querySelectorAll<HTMLElement>(
        "[role='menu'] [role='menuitem']"
      ),
    ].find((i) => i.textContent === title)!;
  const modal = () =>
    document.querySelector<HTMLElement>('.mantine-Modal-content');
  const modalTitle = () =>
    document.querySelector('.mantine-Modal-title')?.textContent;
  // Opens the ⋯ named `label`, which opens a menu and no dialog
  const openMenu = async (label: string) => {
    await click(named(label)!);
    await waitForPage(() => expect(items().length).toBeGreaterThan(0));
    expect(modal()).toBeNull();
  };
  const openEditing = async () => {
    await openPage();
    await click(button('Edit'));
  };

  it('gives a Viz Brick a pencil that opens its editor, and a ⋯, named by its label, that lists its actions, Edit first and Remove last', async () => {
    await openEditing();
    const chart = tour('viz-widget-Text Output-3')!;
    expect(chart.querySelector("[aria-label='Edit Upper']")).not.toBeNull();
    expect(
      chart.querySelector("[aria-label='Actions for Upper']")
    ).not.toBeNull();

    await click(named('Edit Upper')!);
    await waitForPage(() => expect(modalTitle()).toBe('Edit Viz Brick'));
    act(() => modals.closeAll());
    await waitForPage(() => expect(modal()).toBeNull());

    await openMenu('Actions for Upper');
    expect(items()).toEqual([
      'Edit Viz Brick…',
      'View Data',
      'Remove Viz Brick',
    ]);
    await click(item('Edit Viz Brick…'));
    await waitForPage(() => expect(modalTitle()).toBe('Edit Viz Brick'));
  });

  it("removes a Viz Brick from its ⋯, as the editor's Remove does, which shows as a change", async () => {
    await openEditing();
    expect(isDirty()).toBe(false);
    await openMenu('Actions for Upper again');
    await click(item('Remove Viz Brick'));
    await waitForPage(() =>
      expect(tour('viz-widget-Text Output-4')).toBeNull()
    );
    expect(tour('viz-widget-Text Output-3')).not.toBeNull();
    expect(isDirty()).toBe(true);
  });

  it('gives an Input Brick the same pencil and ⋯, over its input', async () => {
    await openEditing();
    const input = tour('input-widget-wrapper-1')!;
    expect(input.querySelector("[aria-label='Edit Text']")).not.toBeNull();

    await openMenu('Actions for Text');
    expect(items()).toEqual([
      'Edit Input Brick…',
      'View Data',
      'Remove Input Brick',
    ]);
    act(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    );

    await click(named('Edit Text')!);
    await waitForPage(() => expect(modalTitle()).toBe('Edit Input Brick'));
  });

  it('names a brick editor by its title alone, with its Close beside the heading, not in it', async () => {
    await openEditing();
    await click(named('Edit Text')!);
    await waitForPage(() => expect(modalTitle()).toBe('Edit Input Brick'));
    const editor = document.querySelector<HTMLElement>("[role='dialog']")!;
    // What names the dialog: its heading, the title's text and nothing else
    const heading = document.getElementById(
      editor.getAttribute('aria-labelledby')!
    )!;
    expect(heading.tagName).toBe('H2');
    expect(heading.textContent).toBe('Edit Input Brick');
    expect(heading.querySelector('button, [aria-label], p')).toBeNull();

    const close = editor.querySelector<HTMLElement>(
      "button[aria-label='Close']"
    )!;
    expect(heading.contains(close)).toBe(false);
    await click(close);
    await waitForPage(() => expect(modal()).toBeNull());
  });

  it("shows no widget's pencil or ⋯ with Edit off", async () => {
    await openPage();
    expect(document.querySelector("[data-tour='widget-edit']")).toBeNull();
    expect(document.querySelector("[data-tour='widget-actions']")).toBeNull();
  });

  it("gives each tab a ⋯ button named by it, whose menu edits or deletes that tab, even when it isn't the one shown", async () => {
    await openEditing();
    expect(named('Actions for Upper case')!.tagName).toBe('BUTTON');
    await openMenu('Actions for Echo');
    expect(items()).toEqual(['Edit tab…', 'Delete tab…']);

    await click(item('Delete tab…'));
    await waitForPage(() =>
      expect(modal()?.textContent).toContain('This will delete the "Echo" tab and the 2 bricks in it.')
    );
    const field = modal()!.querySelector<HTMLInputElement>('input')!;
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!.call(field, 'Delete');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(modal()!.querySelector("button[type='submit']")!);
    await waitForPage(() => expect(named('Actions for Echo')).toBeNull());
    expect(named('Actions for Upper case')).not.toBeNull();
    expect(container.textContent).toContain('Upper');
  });

  it('gives a panel a ⋯ named by its title, whose menu edits or deletes it', async () => {
    await openEditing();
    await openMenu('Actions for Result');
    expect(items()).toEqual(['Edit panel…', 'Delete panel…']);
    await click(item('Edit panel…'));
    await waitForPage(() => expect(modalTitle()).toBe('Edit panel'));
  });

  it("names a collapsible panel's chevron by what a click does and by the panel, with its state and what it opens", async () => {
    await openPage();
    const chevron = named('Collapse Result')!;
    expect(chevron.tagName).toBe('BUTTON');
    expect(chevron.getAttribute('aria-expanded')).toBe('true');
    const content = document.getElementById(
      chevron.getAttribute('aria-controls')!
    );
    expect(content?.textContent).toContain('Upper');
    await click(chevron);
    await waitForPage(() => expect(named('Expand Result')).toBe(chevron));
    expect(chevron.getAttribute('aria-expanded')).toBe('false');
    expect(named('Collapse Result')).toBeNull();
    await click(chevron);
    await waitForPage(() => expect(named('Collapse Result')).toBe(chevron));
    expect(chevron.getAttribute('aria-expanded')).toBe('true');
  });

  it("has the dagboard's settings in the toolbar's ⋯, and no ⋯ beside the inputs' Refresh", async () => {
    await openEditing();
    // The inputs' card has only its input's ⋯
    const inputs = tour('dagboard-inputs')!;
    const dots = [
      ...inputs.querySelectorAll("[data-icon='tabler:dots-vertical']"),
    ];
    expect(dots).toHaveLength(1);
    expect(
      dots[0]!.closest("[data-tour='input-widget-wrapper-1']")
    ).not.toBeNull();

    // In view mode too
    await click(button('Edit'));
    await click(button('More'));
    await waitForPage(() =>
      expect(tour('dagboard-more-settings')).not.toBeNull()
    );
    expect(tour('dagboard-more-settings')!.textContent).toBe(
      'Dagboard settings…'
    );
    await click(tour('dagboard-more-settings')!);
    await waitForPage(() => expect(modalTitle()).toBe('Dagboard settings'));
    expect(modal()!.textContent).toContain('Refresh on input change');
  });

  it("counts a change to the dagboard's settings made in view mode as one to save, until it's set back", async () => {
    // Without the subdagboard, whose selector's brick the dialog doesn't list
    await openPage({
      dagboard: {
        ...(settingsAndLayouts as DagboardJson),
        subdagboardSelector: [],
      },
    });
    const hide = () =>
      document.querySelector<HTMLInputElement>(
        '[data-tour="form-hideRefreshButton"]'
      )!;
    const toggleHide = async () => {
      await click(button('More'));
      await waitForPage(() =>
        expect(tour('dagboard-more-settings')).not.toBeNull()
      );
      await click(tour('dagboard-more-settings')!);
      await waitForPage(() => expect(modal()).not.toBeNull());
      await act(async () => hide().click());
      await act(async () =>
        [...modal()!.querySelectorAll('button')]
          .find((b) => b.textContent === 'Save')!
          .click()
      );
      await waitForPage(() => expect(modal()).toBeNull());
    };
    expect(isDirty()).toBe(false);

    await toggleHide();
    expect(isDirty()).toBe(true);

    await toggleHide();
    expect(isDirty()).toBe(false);
  });

  it("has a gear for the dagboard's settings in studio's edit strip, which has no toolbar ⋯, while Edit is on", async () => {
    await openPage({ slots: {} });
    expect(tour('dagboard-toolbar-settings')).toBeNull();
    act(() => useLayoutStore.getState().setDashboardEditMode('layout'));
    const gear = tour('dagboard-toolbar-settings')!;
    expect(gear.getAttribute('aria-label')).toBe('Dagboard settings');
    await click(gear);
    await waitForPage(() => expect(modalTitle()).toBe('Dagboard settings'));
  });
});
