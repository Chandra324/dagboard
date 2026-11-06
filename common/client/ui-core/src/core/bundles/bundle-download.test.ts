// @vitest-environment jsdom
// jsdom provides the document the download's anchor goes in.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bundleFileName, downloadBundle } from './bundle-download.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  // @ts-expect-error jsdom has no object URLs, so the test adds them
  delete URL.createObjectURL;
  // @ts-expect-error as above
  delete URL.revokeObjectURL;
});

/** The bytes of a Blob, which jsdom reads only with FileReader. */
const bytesOf = (blob: Blob) =>
  new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

describe('bundleFileName', () => {
  it('names the file with the local date', () => {
    expect(bundleFileName('workspace', new Date(2026, 0, 5, 23, 59))).toBe(
      'workspace-2026-01-05.zip'
    );
    expect(bundleFileName('prices', new Date(2026, 9, 19))).toBe(
      'prices-2026-10-19.zip'
    );
  });
});

describe('downloadBundle', () => {
  it('clicks a temporary anchor on an object URL of the bytes as a zip, and revokes the URL after', async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:bundle');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clicked: { href: string; download: string; inDocument: boolean }[] =
      [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicked.push({
        href: this.href,
        download: this.download,
        inDocument: document.body.contains(this),
      });
    });

    downloadBundle(new Uint8Array([80, 75, 3, 4]), 'workspace-2026-10-19.zip');

    expect(clicked).toEqual([
      {
        href: 'blob:bundle',
        download: 'workspace-2026-10-19.zip',
        inDocument: true,
      },
    ]);
    expect(document.querySelector('a')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:bundle');

    vi.useRealTimers();
    const blob = createObjectURL.mock.calls[0]![0];
    expect(blob.type).toBe('application/zip');
    expect(await bytesOf(blob)).toEqual(new Uint8Array([80, 75, 3, 4]));
  });
});
