// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act, useState } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import de from '@microquant/model/core/i18n/catalogs/de.json';
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
} from '@microquant/model/core/i18n/locale';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ViewStateKeyProvider,
  ViewStatesProvider,
  type ViewStates,
} from '../../shared/view-state.ts';
import type { CardVizWidgetProps } from './config.ts';
import CardWidget from './widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

addLanguage('de', async () => ({ catalog: de }));

// Three positions, by symbol
const TABLE: TableType = [
  { name: 'symbol', type: 'str', isIndex: true, values: ['AAA', 'BBB', 'CCC'] },
  { name: 'name', type: 'str', values: ['Acme', 'Bolt', 'Crane'] },
  { name: 'price', type: 'float', values: [1234.5, 98.25, null] },
  { name: 'qty', type: 'int', values: [100, 2500, 7] },
  { name: 'open', type: 'bool', values: [true, false, true] },
  {
    name: 'since',
    type: 'date',
    values: [
      new Date('2025-01-02T00:00:00Z'),
      new Date('2025-02-03T00:00:00Z'),
      new Date('2025-03-04T00:00:00Z'),
    ],
  },
  { name: 'logo', type: 'str', values: ['data:image/png;base64,AAAA', '', ''] },
  { name: 'internal', type: 'str', values: ['x', 'y', 'z'] },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  await chooseLocale(ENGLISH);
});

type Settings = CardVizWidgetProps['settings'];
const SETTINGS: Settings = {
  Fields: JSON.stringify([
    { name: 'name', label: 'Name', required: true },
    { name: 'price', label: 'Price', format: '$0,0.00' },
  ]),
  'Title Field': 'name',
  'Image Field': 'logo',
  'Highlight Fields': ['price'],
  'Hide Fields': ['internal'],
  Mode: 'read-only',
  'Allow Edit': false,
  Columns: '1',
  CSS: '',
};

type Outputs = CardVizWidgetProps['outputs'];

/** Draws the card as the dagboard's widget 4, keeping the outputs it sends. */
function draw({
  settings = {},
  table = TABLE,
  states = new Map(),
}: {
  settings?: Partial<Settings>;
  table?: TableType;
  states?: ViewStates;
} = {}) {
  const sent: Outputs[] = [];
  let setTable: (table: TableType) => void;
  function Panel() {
    const [state, setState] = useState({
      table,
      outputs: { Record: [], 'Picked Row': [] } as Outputs,
    });
    setTable = (next) => setState((prev) => ({ ...prev, table: next }));
    return (
      <CardWidget
        label=""
        disabled={false}
        required={false}
        settings={{ ...SETTINGS, ...settings }}
        inputs={{ '': state.table }}
        outputs={state.outputs}
        onWidgetUpdate={(outputs) => {
          sent.push(outputs);
          setState((prev) => ({ ...prev, outputs }));
        }}
      />
    );
  }
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <ViewStatesProvider value={states}>
            <ViewStateKeyProvider value="4">
              <Panel />
            </ViewStateKeyProvider>
          </ViewStatesProvider>
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return { sent, retable: (next: TableType) => act(() => setTable(next)) };
}

const text = () => container.textContent ?? '';
const button = (label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ??
  [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === label
  );
/** A shown field's label and value. */
const shown = (field: string) =>
  [
    ...(container
      .querySelector(`[data-field="${field}"]`)
      ?.querySelectorAll('p') ?? []),
  ].map((p) => p.textContent);
const input = (field: string) =>
  container.querySelector<HTMLInputElement>(`[data-field="${field}"] input`);

function click(element: HTMLElement | null | undefined) {
  expect(element).toBeTruthy();
  act(() => element!.click());
}

function type(field: string, value: string) {
  const element = input(field)!;
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const values = (table: TableType | undefined) =>
  Object.fromEntries(
    (table ?? []).map(({ name, values }) => [name, values[0]])
  );

describe('the Card', () => {
  it("shows the first row's fields, each label with its value formatted by its type", () => {
    draw();
    expect(container.querySelector('h5')?.textContent).toBe('Acme');
    expect(shown('price')).toEqual(['Price', '$1,234.50']);
    expect(shown('symbol')).toEqual(['symbol', 'AAA']);
    expect(shown('qty')).toEqual(['qty', '100']);
    expect(shown('open')).toEqual(['open', 'Yes']);
    expect(shown('since')).toEqual(['since', '2025-01-02']);
    // the title and the image show once, at the top, and a hidden field not at all
    expect(shown('name')).toEqual([]);
    expect(shown('internal')).toEqual([]);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'data:image/png;base64,AAAA'
    );
    // a highlighted field shows above the others, larger
    const order = [...container.querySelectorAll('[data-field]')].map((e) =>
      e.getAttribute('data-field')
    );
    expect(order).toEqual(['price', 'symbol', 'qty', 'open', 'since']);
  });

  it('shows a boolean in the chosen language, and an empty one as a dash', async () => {
    const table: TableType = [
      { name: 'name', type: 'str', values: ['Acme', 'Bolt', 'Crane'] },
      { name: 'open', type: 'bool', values: [true, null, false] },
    ];
    draw({ table });
    expect(shown('open')).toEqual(['open', 'Yes']);
    click(button('Next row'));
    expect(shown('open')).toEqual(['open', '—']);
    click(button('Next row'));
    expect(shown('open')).toEqual(['open', 'No']);

    await act(() => chooseLocale({ ...ENGLISH, language: 'de' }));
    expect(shown('open')).toEqual(['open', 'Nein']);
  });

  it('picks a row with its row picker, and sends the row it shows', () => {
    const { sent } = draw();
    expect(text()).toContain('Row 1 of 3');
    expect(button('Previous row')!.disabled).toBe(true);

    click(button('Next row'));
    expect(text()).toContain('Row 2 of 3');
    expect(container.querySelector('h5')?.textContent).toBe('Bolt');
    expect(shown('qty')).toEqual(['qty', '2,500']);
    // the first row, sent as it drew, then the second
    expect(sent).toHaveLength(2);
    expect(sent[1]!['Picked Row']).toEqual([
      { name: 'symbol', type: 'str', isIndex: true, values: ['BBB'] },
      { name: 'name', type: 'str', values: ['Bolt'] },
      { name: 'price', type: 'float', values: [98.25] },
      { name: 'qty', type: 'int', values: [2500] },
      { name: 'open', type: 'bool', values: [false] },
      {
        name: 'since',
        type: 'date',
        values: [new Date('2025-02-03T00:00:00Z')],
      },
      { name: 'logo', type: 'str', values: [''] },
      { name: 'internal', type: 'str', values: ['y'] },
    ]);

    click(button('Next row'));
    expect(shown('price')).toEqual(['Price', '—']);
    expect(button('Next row')!.disabled).toBe(true);
  });

  it('leaves its arrows and its pencil out of a PDF, and keeps the row it shows', () => {
    draw({ settings: { 'Allow Edit': true } });
    for (const name of ['Previous row', 'Next row', 'Edit']) {
      expect(button(name)!.classList).toContain('report-screen-only');
    }
    expect(
      container.querySelector('[data-testid="card-row"]')!.closest('.report-screen-only')
    ).toBeNull();
  });

  // Picked Row is the row the card shows
  it('sends the row it shows as Picked Row once it draws, without a click', () => {
    const { sent } = draw();
    expect(sent).toHaveLength(1);
    expect(values(sent[0]!['Picked Row'])).toMatchObject({
      symbol: 'AAA',
      name: 'Acme',
    });
    expect(sent[0]!.Record).toEqual([]);
  });

  it('sends Picked Row again for the row it shows after a new table, and an empty table for no rows', () => {
    const { sent, retable } = draw();
    click(button('Next row'));
    click(button('Next row'));
    expect(values(sent.at(-1)!['Picked Row'])).toMatchObject({ name: 'Crane' });

    retable([{ name: 'name', type: 'str', values: ['Dune', 'Echo'] }]);
    expect(text()).toContain('Row 1 of 2');
    expect(sent).toHaveLength(4);
    expect(sent[3]!['Picked Row']).toEqual([
      { name: 'name', type: 'str', values: ['Dune'] },
    ]);

    retable([{ name: 'name', type: 'str', values: [] }]);
    expect(text()).toContain('No record');
    expect(sent).toHaveLength(5);
    expect(sent[4]!['Picked Row']).toEqual([]);
  });

  it("doesn't send Picked Row again when the dagboard redraws the same table", () => {
    const { sent, retable } = draw();
    expect(sent).toHaveLength(1);

    retable(structuredClone(TABLE));
    expect(sent).toHaveLength(1);
  });

  it('keeps the row it shows when the dagboard draws it anew, and starts again at the first with a new table', () => {
    const states: ViewStates = new Map();
    draw({ states });
    click(button('Next row'));
    act(() => root.unmount());
    root = createRoot(container);
    const { retable } = draw({ states });
    expect(text()).toContain('Row 2 of 3');

    retable([{ name: 'name', type: 'str', values: ['Dune', 'Echo'] }]);
    expect(text()).toContain('Row 1 of 2');
    expect(container.querySelector('h5')?.textContent).toBe('Dune');
  });

  it('has no Edit button unless it allows editing', () => {
    draw();
    expect(button('Edit')).toBeFalsy();
    expect(input('name')).toBeNull();
  });

  it('switches to editing, and sends the edited record on Save', () => {
    const { sent } = draw({ settings: { 'Allow Edit': true } });
    click(button('Edit'));
    expect(input('name')!.value).toBe('Acme');
    // the index names the record, so it isn't edited
    expect(input('symbol')!.disabled).toBe(true);

    type('name', 'Acme Corp');
    type('qty', '150');
    click(button('Save'));
    // Picked Row as it drew, then the record
    expect(sent).toHaveLength(2);
    expect(values(sent[1]!['Picked Row'])).toMatchObject({ name: 'Acme' });
    expect(values(sent[1]!.Record)).toEqual({
      name: 'Acme Corp',
      price: 1234.5,
      symbol: 'AAA',
      qty: 150,
      open: true,
      since: new Date('2025-01-02T00:00:00Z'),
      logo: 'data:image/png;base64,AAAA',
      internal: 'x',
    });
    expect(sent[1]!.Record.find(({ name }) => name === 'symbol')?.isIndex).toBe(
      true
    );
    // back to read-only, showing what was saved
    expect(input('name')).toBeNull();
    expect(container.querySelector('h5')?.textContent).toBe('Acme Corp');
    expect(shown('qty')).toEqual(['qty', '150']);
  });

  it('discards the edits on Cancel', () => {
    const { sent } = draw({ settings: { 'Allow Edit': true } });
    click(button('Edit'));
    type('name', 'Nope');
    click(button('Cancel'));
    expect(sent.map(({ Record }) => Record)).toEqual([[]]);
    expect(container.querySelector('h5')?.textContent).toBe('Acme');
  });

  it('is a form when editable, whose Save checks the fields first', () => {
    const { sent } = draw({ settings: { Mode: 'editable' } });
    expect(button('Edit')).toBeFalsy();
    type('name', '');
    click(button('Save'));
    expect(sent.map(({ Record }) => Record)).toEqual([[]]);
    expect(text()).toContain('This field is required');

    type('name', 'Ace');
    click(button('Save'));
    expect(values(sent[1]!.Record)).toMatchObject({ name: 'Ace' });
    // still a form
    expect(input('name')!.value).toBe('Ace');
  });

  it('says when it has no record', () => {
    const { sent } = draw({
      table: [{ name: 'name', type: 'str', values: [] }],
    });
    expect(text()).toContain('No record');
    // Picked Row stays the empty table it is
    expect(sent).toEqual([]);
    expect(container.querySelector('[data-field]')).toBeNull();
  });

  it('shows a bytes column as its image, for the row it shows', () => {
    const logos = [
      { typeRef: 'image/png', value: 'AAAA' },
      { typeRef: 'image/svg+xml', value: 'BBBB' },
      { typeRef: 'image/png', value: '' },
    ];
    draw({
      table: [
        { name: 'name', type: 'str', values: ['Acme', 'Bolt', 'Crane'] },
        { name: 'logo', type: 'bytes', values: logos },
      ] as TableType,
    });
    const src = () => container.querySelector('img')?.getAttribute('src');
    expect(src()).toBe('data:image/png;base64,AAAA');
    expect(text()).not.toContain('[object Object]');
    click(button('Next row'));
    expect(src()).toBe('data:image/svg+xml;base64,BBBB');
    // a file with no data has no image
    click(button('Next row'));
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows a file field by its type and size, and sends it unchanged in Record', () => {
    const report = { typeRef: 'application/pdf', value: 'JVBERi0x' };
    const { sent } = draw({
      settings: { 'Allow Edit': true },
      table: [
        { name: 'name', type: 'str', values: ['Acme'] },
        { name: 'report', type: 'bytes', values: [report] },
      ] as TableType,
    });
    expect(shown('report')).toEqual(['report', 'PDF Document, 6 bytes']);
    expect(text()).not.toContain('[object Object]');
    click(button('Edit'));
    type('name', 'Acme Corp');
    click(button('Save'));
    const record = sent.at(-1)!.Record;
    expect(record.find(({ name }) => name === 'report')).toEqual({
      name: 'report',
      type: 'bytes',
      values: [report],
    });
    expect(values(record).name).toBe('Acme Corp');
  });
});
