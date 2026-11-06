// @vitest-environment jsdom
// A page's chunk that fails while the page is being left never settles, so lazyRouteComponent
// doesn't reload the page, which would abort the one the user asked for; and fails as before once
// the user acts on the page again.
import { describe, expect, it } from 'vitest';
import { leavable } from './leaving.ts';

const failing = leavable(() => Promise.reject(new TypeError('error loading dynamically imported module: /assets/HomeRoute.js')));

/** What `promise` came to within a few turns of the event loop. */
async function outcome(promise: Promise<unknown>): Promise<string> {
  return Promise.race([
    promise.then(
      () => 'resolved',
      (error: Error) => `rejected: ${error.message}`,
    ),
    new Promise<string>((resolve) => setTimeout(() => resolve('pending'), 50)),
  ]);
}

describe('leavable', () => {
  it('gives the chunk, or its failure, while the page stays', async () => {
    await expect(leavable(() => Promise.resolve({ default: 'page' }))()).resolves.toEqual({ default: 'page' });
    expect(await outcome(failing())).toBe('rejected: error loading dynamically imported module: /assets/HomeRoute.js');
  });

  it('never settles a failure once the page is being left, until the user acts on it again', async () => {
    dispatchEvent(new Event('beforeunload'));
    expect(await outcome(failing())).toBe('pending');
    await expect(leavable(() => Promise.resolve('loaded'))()).resolves.toBe('loaded');

    dispatchEvent(new Event('pointerdown'));
    expect(await outcome(failing())).toMatch(/^rejected: /);
    dispatchEvent(new Event('beforeunload'));
    dispatchEvent(new Event('keydown'));
    expect(await outcome(failing())).toMatch(/^rejected: /);
    dispatchEvent(new Event('beforeunload'));
    dispatchEvent(new Event('pageshow'));
    expect(await outcome(failing())).toMatch(/^rejected: /);
  });
});
