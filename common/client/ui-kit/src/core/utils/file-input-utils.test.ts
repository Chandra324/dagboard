// @vitest-environment jsdom
// jsdom provides File and FileReader.
import { describe, expect, it } from 'vitest';

import type { Any } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import {
  bytesToBase64,
  fileMimeType,
  fileName,
  fileSize,
  fileToAny,
} from './file-input-utils.ts';

// A plain per-byte encoding, to check the output is unchanged
function oldBase64(bytes: Uint8Array): string {
  return btoa(bytes.reduce((acc, byte) => acc + String.fromCharCode(byte), ''));
}

describe("a File input's encoding", () => {
  it('gives the same base64 for every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(bytesToBase64(bytes)).toBe(oldBase64(bytes));
  });

  it('encodes no bytes as an empty text', () => {
    expect(bytesToBase64(new Uint8Array())).toBe('');
  });

  it('encodes a file of a few MB, across chunk ends, with its type', async () => {
    const bytes = Uint8Array.from(
      { length: 3 * 1024 * 1024 + 7 },
      (_, i) => (i * 31 + (i >> 8)) & 0xff
    );
    const file = new File([bytes], 'prices.csv', { type: 'text/csv' });

    const anybytes = await fileToAny(file);

    expect(anybytes.typeRef).toBe('text/csv');
    const decoded = atob(anybytes.value);
    expect(decoded.length).toBe(bytes.length);
    let differ = 0;
    for (let i = 0; i < bytes.length; i++) {
      if (decoded.charCodeAt(i) != bytes[i]) differ++;
    }
    expect(differ).toBe(0);
  });
});

describe("a File input's file", () => {
  const any = (typeRef: string, bytes: string) => ({ typeRef, value: btoa(bytes) });

  it('reads the type of a Parquet file, which the browser gives none', () => {
    expect(fileMimeType(any('', 'PAR1abcdPAR1'))).toBe('application/vnd.apache.parquet');
    expect(fileMimeType(any('', 'abc'))).toBe('');
    expect(fileMimeType({ value: btoa('PAR1') } as Any)).toBe('application/vnd.apache.parquet');
  });

  it('names a downloaded file with the extension its type gives', () => {
    expect(fileName(any('', 'PAR1abcdPAR1'), 'download')).toBe('download.parquet');
    expect(fileName(any('application/vnd.ms-excel', 'a,b'), 'download')).toBe('download.csv');
    expect(fileName(any('application/x-unknown', 'a'), 'download')).toBe('download');
  });

  it('gives the size of the bytes', () => {
    for (const length of [0, 1, 2, 3, 4, 1000]) {
      expect(fileSize(any('', 'x'.repeat(length)))).toBe(length);
    }
  });
});
