import { createElement, forwardRef } from 'react';
import { afterEach, beforeEach, expect, vi } from 'vitest';

// Iconify's Icon loads an icon it's given by name from Iconify's API, on a timer, and sets its
// state once the icon arrives. When a test file ended first, the timer fired after jsdom's
// teardown and failed the run with "window is not defined". In tests, an icon given by name draws
// as the empty span iconify draws while it loads, and loads nothing. An icon given as its data,
// which needs no load, draws as it does in the app. A test file's own mock of Iconify replaces
// this one.
vi.mock('@iconify/react', async (importOriginal) => {
  const iconify = await importOriginal<typeof import('@iconify/react')>();
  const Icon = forwardRef<SVGSVGElement, Parameters<typeof iconify.Icon>[0]>(
    function Icon(props, ref) {
      return typeof props.icon === 'string'
        ? createElement('span', { 'data-iconify': props.icon })
        : createElement(iconify.Icon, { ...props, ref });
    }
  );
  return { ...iconify, Icon };
});

// Every test's rendered text names no _private or _root: people read their own
// things with no namespace, and the rest by @microquant/contracts/names' display names. A jsdom test
// records the text that it puts in the page, as it goes, and fails at its end if any of it has one.
const UNDERSCORE_NAMES = /_private|_root/;

let observer: MutationObserver | undefined;
let found: string[] = [];

// The text of a node the page shows, but a style's or a script's
function read(node: Node) {
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (element?.closest('style, script')) {
    return;
  }
  const text = node.textContent ?? '';
  if (UNDERSCORE_NAMES.test(text)) {
    found.push(text);
  }
}

const readAll = (records: MutationRecord[]) => {
  for (const record of records) {
    if (record.type === 'characterData') {
      read(record.target);
    } else {
      record.addedNodes.forEach(read);
    }
  }
};

beforeEach(() => {
  if (typeof document === 'undefined') {
    return;
  }
  found = [];
  observer = new MutationObserver(readAll);
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
});

afterEach(() => {
  if (observer === undefined) {
    return;
  }
  readAll(observer.takeRecords());
  observer.disconnect();
  observer = undefined;
  expect(found, 'rendered text with _private or _root').toEqual([]);
});
