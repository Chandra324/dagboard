// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act, forwardRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DefaultAppearance } from '../../core/appearance/Appearance.types.ts';
import { renderWithAppearance } from '../../core/appearance/render-with-appearance.tsx';
import {
  ShellSlotsProvider,
  type SavePicker,
  type ShellSlots,
} from '../../core/layouts/main-layout/ShellSlots.tsx';
import SaveFunctionForm from './SaveFunctionForm.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

const DEFAULTS: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition Studio',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

const RUNTIMES: SavePicker = {
  label: 'Runtime',
  options: [
    {
      group: 'acme',
      items: [{ value: 'acme.lib/python', label: 'lib/python' }],
    },
  ],
};

// An edition's field for where it's saved, which refuses one of its options
const WHERE: SavePicker = {
  label: 'Space',
  options: [
    {
      group: 'team',
      items: [
        { label: 'shared', value: 'acme.shared' },
        { label: 'lib', value: 'acme.lib' },
      ],
    },
  ],
  isValid: (value) =>
    value === 'acme.lib' ? 'Not a space you can save to' : undefined,
};

let unmount: (() => void) | undefined;

beforeEach(() => {
  // The pickers scroll to their selected option as they open, which jsdom can't
  Element.prototype.scrollIntoView = vi.fn();
  // The pickers' scroll areas watch their size
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

/**
 * Renders the form for a library brick of the render's scope, whose root org is `acme` and private
 * bucket `home`, with the edition's `slots`, and submits it with the brick's `name`, `stats.mean`
 * unless given, once the user has left each field. Resolves to the form's text and what it saved.
 */
async function saveWith(
  slots: ShellSlots,
  {
    bucket,
    runtimes,
    name = 'stats.mean',
    inPlace = false,
    own,
    exists,
    typed,
  }: {
    bucket: string;
    runtimes?: typeof RUNTIMES;
    name?: string;
    inPlace?: boolean;
    own?: boolean;
    exists?: (org: string, bucket: string, name: string) => Promise<boolean>;
    /** A name the user types in place of the brick's, before saving. */
    typed?: string;
  }
) {
  const onSave = vi.fn();
  const rendered = await renderWithAppearance(
    <ShellSlotsProvider slots={slots}>
      <SaveFunctionForm
        name={name}
        org="acme"
        bucket={bucket}
        environment="acme.lib/python"
        runtime={runtimes}
        onSave={onSave}
        inPlace={inPlace}
        own={own}
        exists={exists}
      />
    </ShellSlotsProvider>,
    { defaults: DEFAULTS }
  );
  unmount = rendered.unmount;

  if (typed !== undefined) {
    await type(rendered.container, typed);
  }
  // The form checks a field when the user leaves it
  for (const input of rendered.container.querySelectorAll('input')) {
    await act(async () => {
      input.focus();
      input.blur();
    });
  }
  const save = [...rendered.container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Save'
  );
  await act(async () => save?.click());
  return { text: rendered.container.textContent, onSave, rendered };
}

/** Types `name` in the form's name field, as the user does. */
async function type(container: HTMLElement, name: string) {
  // The name field is the form's first
  const input = container.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      input,
      name
    );
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** The form's button labelled `label`, if it has one. */
const button = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll('button')].find(
    (button) => button.textContent === label
  );

describe("the brick editor's save form", () => {
  it("has no bucket or runtime field without the edition's, and saves to the private bucket with the brick's runtime", async () => {
    const { text, onSave } = await saveWith({}, { bucket: 'lib' });

    expect(text).not.toContain('Space');
    expect(text).not.toContain('Runtime');
    expect(onSave).toHaveBeenCalledWith(
      'stats.mean',
      'acme',
      'home',
      'acme.lib/python',
      false
    );
  });

  it("saves a source's brick in its source, in place", async () => {
    const { text, onSave } = await saveWith(
      {},
      { bucket: 'github.com/acme/rates', inPlace: true }
    );

    expect(text).not.toContain('Space');
    expect(onSave).toHaveBeenCalledWith(
      'stats.mean',
      'acme',
      'github.com/acme/rates',
      'acme.lib/python',
      false
    );
  });

  it("offers the edition's fields for where it's saved and its runtime", async () => {
    const { text, onSave } = await saveWith(
      { savePickers: { useWhere: () => WHERE } },
      { bucket: 'shared', runtimes: RUNTIMES }
    );

    expect(text).toContain('Space');
    expect(text).toContain('Runtime');
    expect(onSave).toHaveBeenCalledWith(
      'stats.mean',
      'acme',
      'shared',
      'acme.lib/python',
      false
    );
  });

  it("doesn't save where the edition's field finds the value wrong", async () => {
    const { text, onSave } = await saveWith(
      { savePickers: { useWhere: () => WHERE } },
      { bucket: 'lib' }
    );
    expect(text).toContain('Not a space you can save to');
    expect(onSave).not.toHaveBeenCalled();

    // Without its check, the form takes the value
    const { onSave: onSaveUnchecked } = await saveWith(
      { savePickers: { useWhere: () => ({ ...WHERE, isValid: undefined }) } },
      { bucket: 'lib' }
    );
    expect(onSaveUnchecked).toHaveBeenCalledWith(
      'stats.mean',
      'acme',
      'lib',
      'acme.lib/python',
      false
    );
  });

  it.each(['math.square', '_helper', 'f', 'match'])(
    'saves a name of Python identifiers joined by single dots: %s',
    async (name) => {
      const { onSave } = await saveWith({}, { bucket: 'lib', name });

      expect(onSave).toHaveBeenCalledWith(
        name,
        'acme',
        'home',
        'acme.lib/python',
        false
      );
    }
  );

  it.each(['a..b', 'a.', 'a.1b', 'a.class', 'my brick', 'a-b'])(
    "refuses a name the monoserver doesn't save: %s",
    async (name) => {
      const { text, onSave } = await saveWith({}, { bucket: 'lib', name });

      expect(text).toContain(
        "Name can only contain letters, numbers, underscores, and single periods between parts. A part can't start with a number or be a Python keyword such as class"
      );
      expect(onSave).not.toHaveBeenCalled();
    }
  );

  it.each(['my brick', '1abc', ''])(
    'refuses %j submitted with Enter before the name is left, and says why',
    async (typed) => {
      const onSave = vi.fn();
      const rendered = await renderWithAppearance(
        <ShellSlotsProvider slots={{}}>
          <SaveFunctionForm
            name="stats.mean"
            org="acme"
            bucket="lib"
            environment="acme.lib/python"
            runtime={undefined}
            onSave={onSave}
          />
        </ShellSlotsProvider>,
        { defaults: DEFAULTS }
      );
      unmount = rendered.unmount;
      await type(rendered.container, typed);
      // Enter in the field submits the form, and leaves no field
      await act(async () => {
        rendered.container
          .querySelector('form')!
          .dispatchEvent(
            new Event('submit', { bubbles: true, cancelable: true })
          );
      });

      expect(onSave).not.toHaveBeenCalled();
      expect(rendered.container.textContent).toContain(
        typed === '' ? 'Name is required' : 'Name can only contain'
      );
      expect(button(rendered.container, 'Save')?.disabled).toBe(true);
    }
  );

  describe('where the bucket has a brick with the name', () => {
    const taken = (...names: string[]) =>
      vi.fn(async (_org: string, _bucket: string, name: string) =>
        names.includes(name)
      );

    it("doesn't save a new brick under a name another brick has, and says so, with Replace it saving over it", async () => {
      const exists = taken('double');
      const { text, onSave, rendered } = await saveWith(
        {},
        { bucket: 'lib', name: '', typed: 'double', exists }
      );

      expect(exists).toHaveBeenCalledWith('acme', 'home', 'double');
      expect(onSave).not.toHaveBeenCalled();
      expect(text).toContain('A Logic Brick called double exists already.');

      await act(async () => button(rendered.container, 'Replace it')?.click());
      expect(onSave).toHaveBeenCalledWith(
        'double',
        'acme',
        'home',
        'acme.lib/python',
        true
      );
    });

    it('names the bucket as the edition\'s field for it does', async () => {
      const { text, onSave } = await saveWith(
        { savePickers: { useWhere: () => WHERE } },
        { bucket: 'shared', name: 'double', exists: taken('double') }
      );

      expect(onSave).not.toHaveBeenCalled();
      expect(text).toContain('shared has a Logic Brick called double already.');
    });

    it('saves under a name no brick has, without Replace it', async () => {
      const { text, onSave } = await saveWith(
        {},
        { bucket: 'lib', name: '', typed: 'triple', exists: taken('double') }
      );

      expect(text).not.toContain('Replace it');
      expect(onSave).toHaveBeenCalledWith(
        'triple',
        'acme',
        'home',
        'acme.lib/python',
        false
      );
    });

    it('asks again once the user types another name, and saves under one no brick has', async () => {
      const { onSave, rendered } = await saveWith(
        {},
        { bucket: 'lib', name: '', typed: 'double', exists: taken('double') }
      );
      expect(button(rendered.container, 'Replace it')).toBeDefined();

      await type(rendered.container, 'triple');
      expect(button(rendered.container, 'Replace it')).toBeUndefined();
      expect(rendered.container.textContent).not.toContain('exists already');

      await act(async () => button(rendered.container, 'Save')?.click());
      expect(onSave).toHaveBeenCalledWith(
        'triple',
        'acme',
        'home',
        'acme.lib/python',
        false
      );
    });

    it('saves a brick of its own in place under its own name without asking', async () => {
      const exists = taken('stats.mean');
      const { onSave } = await saveWith(
        {},
        { bucket: 'home', own: true, exists }
      );

      expect(exists).not.toHaveBeenCalled();
      expect(onSave).toHaveBeenCalledWith(
        'stats.mean',
        'acme',
        'home',
        'acme.lib/python',
        false
      );
    });

    it("asks before a library brick's copy replaces the user's brick with its name", async () => {
      const { onSave } = await saveWith(
        {},
        { bucket: 'lib', exists: taken('stats.mean') }
      );

      expect(onSave).not.toHaveBeenCalled();
    });

    it('leaves it to the save where the check fails', async () => {
      const { onSave } = await saveWith(
        {},
        {
          bucket: 'lib',
          exists: vi.fn(async () => {
            throw new Error('offline');
          }),
        }
      );

      expect(onSave).toHaveBeenCalledWith(
        'stats.mean',
        'acme',
        'home',
        'acme.lib/python',
        false
      );
    });
  });
});
