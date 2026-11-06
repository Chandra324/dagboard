// @vitest-environment jsdom
// The files Settings → Account saves: named by the user's own day, as the workspace's export is,
// and saved through a link whose URL outlives the click.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportFileName, files, localDay } from '../src/account/data.ts';
import { archiveFileName } from '../src/account/storage.ts';

const zone = process.env.TZ;

afterEach(() => {
  process.env.TZ = zone;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the account's files", () => {
  it('are named by the local day, not the UTC one', () => {
    // 9 pm on November 2 in New York is already November 3 in UTC
    process.env.TZ = 'America/New_York';
    const evening = new Date('2026-11-03T02:00:00Z');
    expect(localDay(evening)).toBe('2026-11-02');
    expect(exportFileName(evening)).toBe('dagboard-account-2026-11-02.json');
    expect(archiveFileName(evening)).toBe('dagboard-account-2026-11-02.zip');
    // and 8 am on November 3 in Tokyo is still November 2 in UTC
    process.env.TZ = 'Asia/Tokyo';
    const morning = new Date('2026-11-02T23:00:00Z');
    expect(archiveFileName(morning)).toBe('dagboard-account-2026-11-03.zip');
  });

  it('save through a link in the page, whose URL is kept while the browser reads it', () => {
    vi.useFakeTimers();
    const created = vi.fn(() => 'blob:file');
    const revoked = vi.fn();
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: revoked });
    const clicks: { download: string; inPage: boolean }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ download: this.download, inPage: this.isConnected });
    });
    files.saveBlob('dagboard-account-2026-11-02.zip', new Blob(['zip']));
    expect(clicks).toEqual([{ download: 'dagboard-account-2026-11-02.zip', inPage: true }]);
    // and the link goes once clicked
    expect(document.querySelector('a[download]')).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(revoked).not.toHaveBeenCalled();
    vi.advanceTimersByTime(40_000);
    expect(revoked).toHaveBeenCalledWith('blob:file');
  });
});
