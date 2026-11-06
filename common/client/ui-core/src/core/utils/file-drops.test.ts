// @vitest-environment jsdom
// A file dropped where no place takes it is refused, so the browser doesn't open it in place of the
// app, and a drop a place takes is left to it.
import { afterEach, describe, expect, it } from 'vitest';

import { guardFileDrops } from './file-drops.ts';

let stop: (() => void) | undefined;
afterEach(() => stop?.());

/** Fires drag event `type` at `target`, carrying `types`: resolves to the event. */
function fire(target: EventTarget, type: string, types: string[]) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const dataTransfer = { types, dropEffect: 'copy' };
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  target.dispatchEvent(event);
  return { cancelled: event.defaultPrevented, dropEffect: dataTransfer.dropEffect };
}

describe('the file drop guard', () => {
  it('refuses a file dropped where no place takes it, with the no-drop cursor', () => {
    stop = guardFileDrops();
    const page = document.body.appendChild(document.createElement('div'));
    expect(fire(page, 'dragover', ['Files'])).toEqual({ cancelled: true, dropEffect: 'none' });
    expect(fire(page, 'drop', ['Files']).cancelled).toBe(true);
  });

  it('leaves a drop a place takes to that place', () => {
    stop = guardFileDrops();
    const zone = document.body.appendChild(document.createElement('div'));
    zone.addEventListener('dragover', (event) => {
      event.preventDefault();
      (event as DragEvent).dataTransfer!.dropEffect = 'copy';
    });
    expect(fire(zone, 'dragover', ['Files'])).toEqual({ cancelled: true, dropEffect: 'copy' });
  });

  it('leaves text and links to the browser and the fields', () => {
    stop = guardFileDrops();
    const page = document.body.appendChild(document.createElement('div'));
    expect(fire(page, 'dragover', ['text/plain']).cancelled).toBe(false);
    expect(fire(page, 'drop', ['text/uri-list']).cancelled).toBe(false);
  });

  it('stops with its cleanup', () => {
    guardFileDrops()();
    const page = document.body.appendChild(document.createElement('div'));
    expect(fire(page, 'dragover', ['Files']).cancelled).toBe(false);
  });
});
