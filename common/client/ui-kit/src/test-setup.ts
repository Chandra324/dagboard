// Iconify's Icon loads an icon it's given by name from Iconify's API, on a timer, and sets its
// state once the icon arrives. When a test file ended first, the timer fired after jsdom's
// teardown and failed the run with "window is not defined". In tests, an icon given by name draws
// as the empty span iconify draws while it loads, and loads nothing. An icon given as its data,
// which needs no load, draws as it does in the app. A test file's own mock of Iconify replaces
// this one.
import { createElement, forwardRef } from 'react';
import { vi } from 'vitest';

vi.mock('@iconify/react', async (importOriginal) => {
  const iconify = await importOriginal<typeof import('@iconify/react')>();
  const Icon = forwardRef<SVGSVGElement, Parameters<typeof iconify.Icon>[0]>(
    function Icon(props, ref) {
      return typeof props.icon === 'string'
        ? createElement('span', { 'data-iconify': props.icon })
        : createElement(iconify.Icon, { ...props, ref });
    },
  );
  return { ...iconify, Icon };
});
