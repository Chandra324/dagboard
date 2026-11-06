// @vitest-environment jsdom
// A File input shows what file it holds, and its size, whatever the file's type, even none, as a
// Parquet file has.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import type { Any } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CustomFileInput } from './CustomFileInput.tsx';

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme and the breakpoints
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

/** What the input shows for a file of `type` holding `bytes`. */
function shown(typeRef: string, bytes: string) {
  const value: Any = { typeRef, value: btoa(bytes) };
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <CustomFileInput label="file" value={value} onChange={() => {}} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return container.textContent ?? '';
}

describe('a File input', () => {
  it('names a Parquet file, which has no type, and its size', () => {
    const text = shown('', 'PAR1' + 'x'.repeat(1496) + 'PAR1');
    expect(text).toContain('Parquet File');
    expect(text).toContain('1.5 kB');
  });

  it('names a file with no type it knows as a File', () => {
    expect(shown('', 'some bytes')).toContain('File');
    expect(shown('application/octet-stream', 'some bytes')).toMatch(
      /File10 bytes/
    );
  });

  it('names an unlisted type from its subtype, not the raw type', () => {
    const text = shown('application/json', '{"a": 1}');
    expect(text).toContain('JSON File');
    expect(text).not.toContain('application/json');
    expect(shown('text/tab-separated-values', 'a\tb')).toContain('TSV File');
  });

  it('reads a CSV picked on Windows as a CSV file, and an Excel 97-2003 workbook as one', () => {
    expect(shown('application/vnd.ms-excel', 'a,b\n1,2\n')).toContain(
      'CSV File'
    );
    expect(
      shown('application/vnd.ms-excel', '\xD0\xCF\x11\xE0\xA1\xB1')
    ).toContain('Excel Spreadsheet');
  });
});

/**
 * What the input's Download saves for a file of `type` holding `bytes`, in a field labelled
 * `label`, or named `downloadName`: the file's name, its type and bytes, and whether its link was in
 * the page when clicked.
 */
async function downloaded(
  typeRef: string,
  bytes: string,
  label: ReactNode,
  downloadName?: string
) {
  const value: Any = { typeRef, value: btoa(bytes) };
  const blobs: Blob[] = [];
  const clicks: { name: string; href: string; inPage: boolean }[] = [];
  URL.createObjectURL = (blob: Blob) => {
    blobs.push(blob);
    return `blob:file-${blobs.length}`;
  };
  URL.revokeObjectURL = () => {};
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ name: this.download, href: this.href, inPage: this.isConnected });
    });
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <CustomFileInput
            label={label}
            downloadName={downloadName}
            value={value}
            onChange={() => {}}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  act(() =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Download file"]')!
      .click()
  );
  click.mockRestore();
  const [blob] = blobs;
  return {
    ...clicks[0]!,
    type: blob!.type,
    bytes: await new Promise<Uint8Array>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.readAsArrayBuffer(blob!);
    }),
  };
}

describe("a File input's Download", () => {
  it('names the file after its label, and saves its bytes, not their base64', async () => {
    const file = await downloaded('text/csv', 'a,b\n1,2\n', 'Prices: Q1');
    expect(file.name).toBe('Prices_ Q1.csv');
    expect(file.type).toBe('text/csv');
    expect(new TextDecoder().decode(file.bytes)).toBe('a,b\n1,2\n');
    expect(file.href).toBe('blob:file-1');
    expect(file.inPage).toBe(true);
  });

  it('takes its name where the label is not text, and a generic one where there is none', async () => {
    expect(
      (await downloaded('image/png', '\x89PNG', <b>Logo</b>, 'Logo')).name
    ).toBe('Logo.png');
    expect((await downloaded('image/png', '\x89PNG', <b>Logo</b>)).name).toBe(
      'File.png'
    );
  });

  it('saves a Parquet file, which has no type, as one', async () => {
    const file = await downloaded('', 'PAR1xxxxPAR1', 'Trades');
    expect(file.name).toBe('Trades.parquet');
    expect(file.type).toBe('application/vnd.apache.parquet');
  });
});
