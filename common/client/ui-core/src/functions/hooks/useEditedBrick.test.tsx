// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useEditedBrick, type EditedBrick } from './useEditedBrick.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const METADATA = { doc: '', inputs: [], outputs: [] };
const brick = (code: string): FunctionInfoJson => ({
  code,
  metadata: METADATA,
});
const OLD = brick('def handle(x):\n    return x\n');
const ON_DISK = brick('def handle(x):\n    return 2 * x\n');
const MINE = brick('def handle(x):\n    return 3 * x\n');

let root: Root;
let result: { current: EditedBrick };

function Probe({
  functionId,
  stored,
}: {
  functionId: string;
  stored: FunctionInfoJson;
}) {
  result.current = useEditedBrick(functionId, stored);
  return null;
}

// Renders the page's hook over the stored brick, again as the store changes
function render(functionId: string, stored: FunctionInfoJson) {
  act(() => root.render(<Probe functionId={functionId} stored={stored} />));
}

beforeEach(() => {
  root = createRoot(document.createElement('div'));
  result = {} as { current: EditedBrick };
});

afterEach(() => {
  act(() => root.unmount());
});

describe('useEditedBrick', () => {
  it("names the brick the edits started from, which changes with the edits once another brick is read, and not as the stored one changes", () => {
    render('_private/double', OLD);
    expect(result.current.editedOf).toBe('_private/double');
    render('_private/double', ON_DISK);
    expect(result.current.editedOf).toBe('_private/double');

    // Another brick, still loading, then read: its code and its id come in the same render
    render('_private/triple', undefined as unknown as FunctionInfoJson);
    expect(result.current.editedOf).toBe('_private/double');
    render('_private/triple', MINE);
    expect(result.current.edited).toEqual(MINE);
    expect(result.current.editedOf).toBe('_private/triple');
  });

  it('follows the stored brick while the page has no unsaved edits', () => {
    render('_private/double', OLD);
    expect(result.current.edited).toEqual(OLD);

    render('_private/double', ON_DISK);

    expect(result.current.edited).toEqual(ON_DISK);
    expect(result.current.changed).toBeUndefined();
  });

  it('keeps unsaved edits when the stored brick changes, until the user loads it', () => {
    render('_private/double', OLD);
    act(() => result.current.setEdited(MINE));

    render('_private/double', ON_DISK);

    expect(result.current.edited).toEqual(MINE);
    expect(result.current.changed).toEqual(ON_DISK);
    act(() => result.current.loadChanged());
    expect(result.current.edited).toEqual(ON_DISK);
    expect(result.current.changed).toBeUndefined();
  });

  it('keeps the edits when the user says so, and tells again of a later change', () => {
    render('_private/double', OLD);
    act(() => result.current.setEdited(MINE));
    render('_private/double', ON_DISK);

    act(() => result.current.keepEdits());
    expect(result.current.edited).toEqual(MINE);
    expect(result.current.changed).toBeUndefined();

    const later = brick('def handle(x):\n    return 4 * x\n');
    render('_private/double', later);
    expect(result.current.edited).toEqual(MINE);
    expect(result.current.changed).toEqual(later);
  });

  it('takes the stored brick that a save of the edits gives, with its metadata', () => {
    render('_private/double', OLD);
    act(() => result.current.setEdited(MINE));
    const saved = { ...MINE, metadata: { ...METADATA, doc: 'Triples' } };

    render('_private/double', saved);

    expect(result.current.edited).toEqual(saved);
    expect(result.current.changed).toBeUndefined();
  });

  it("starts again from another brick's stored code", () => {
    render('_private/double', OLD);
    act(() => result.current.setEdited(MINE));

    render('_private/triple', ON_DISK);

    expect(result.current.edited).toEqual(ON_DISK);
    expect(result.current.changed).toBeUndefined();
  });
});
