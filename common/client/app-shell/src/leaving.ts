// A page being left. Firefox cancels the chunks a page is still loading once the user starts another
// page, and lazyRouteComponent reloads a page whose chunk failed, as it does when a release has
// replaced the chunk, which aborts the page the user asked for. So a page's chunk that fails while
// the page is being left never settles. A user who stays, after the unsaved-changes prompt or a
// download, acts on the page again.
let leaving = false;
addEventListener('beforeunload', () => {
  leaving = true;
});
for (const type of ['pageshow', 'pointerdown', 'keydown']) {
  addEventListener(
    type,
    () => {
      leaving = false;
    },
    true,
  );
}

/** `importer`, whose promise never settles when it fails while the page is being left. */
export const leavable =
  <T>(importer: () => Promise<T>) =>
  (): Promise<T> =>
    importer().catch((error: unknown) => (leaving ? new Promise<T>(() => undefined) : Promise.reject(error)));
