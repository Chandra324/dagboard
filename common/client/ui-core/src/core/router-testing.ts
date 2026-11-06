// Going to another page in a test. The router's navigate() resolves once React has rendered
// the page it goes to, which act() holds back until its callback ends, so awaiting it in act() never
// ends. navigated() waits for the router to load the page instead, and act() then renders it.
import type { AnyRouter } from '@tanstack/react-router';
import { act } from 'react';

/**
 * Does `navigation`, such as the router's navigate() or its history's back(), in act(), and waits
 * until the router has loaded where it goes and React has rendered it.
 */
export async function navigated(router: AnyRouter, navigation: () => unknown): Promise<void> {
  await act(async () => {
    const loaded = new Promise<void>((resolve) => {
      const stop = router.subscribe('onLoad', () => {
        stop();
        resolve();
      });
    });
    void navigation();
    await loaded;
  });
}
