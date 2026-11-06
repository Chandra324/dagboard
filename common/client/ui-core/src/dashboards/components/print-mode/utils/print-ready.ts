const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Waits until a print shows the dagboard's results: `whenIdle` resolves once the computes and reads
 * queued are done and no widget shows its loader, then the fonts load, and the page draws what they
 * gave.
 */
export async function whenReadyToPrint(
  whenIdle: () => Promise<void>
): Promise<void> {
  await whenIdle();
  await document.fonts?.ready;
  await nextFrame();
  await nextFrame();
}
