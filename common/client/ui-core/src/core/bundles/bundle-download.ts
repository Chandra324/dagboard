// Downloading a bundle: an object URL on a temporary <a download>, which every browser
// supports, makes no request and needs no file picker.

/** The name of a bundle's file: `<name>-<yyyy-mm-dd>.zip`, on the local date. */
export function bundleFileName(name: string, date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${name}-${day}.zip`;
}

// How long the bundle's URL outlives the click. Firefox may still be reading it after the click
// returns, so it isn't revoked at once.
const REVOKE_AFTER = 40_000;

/** Saves the bundle to the user's downloads as `fileName`. */
export function downloadBundle(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER);
  }
}
