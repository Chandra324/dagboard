// Files dragged from the desktop onto the app. Only some places take a file, such as the
// prompt, and a file dropped anywhere else would get the browser's own drop: it opens an image, a
// PDF or a text file in the tab in place of the app, or downloads it. The guard refuses those
// drops, with the "no drop" cursor, and leaves every drop a place takes, which cancels its
// dragover, to that place.

const carriesFiles = (event: DragEvent): boolean =>
  [...(event.dataTransfer?.types ?? [])].includes('Files');

/** Refuses files dropped on `target` where no place takes them, until the returned cleanup runs. */
export function guardFileDrops(target: Window = window): () => void {
  const onDragOver = (event: DragEvent) => {
    if (!carriesFiles(event) || event.defaultPrevented) return;
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'none';
  };
  const onDrop = (event: DragEvent) => {
    if (carriesFiles(event) && !event.defaultPrevented) event.preventDefault();
  };
  target.addEventListener('dragover', onDragOver);
  target.addEventListener('drop', onDrop);
  return () => {
    target.removeEventListener('dragover', onDragOver);
    target.removeEventListener('drop', onDrop);
  };
}
