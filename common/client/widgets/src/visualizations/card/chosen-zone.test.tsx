// @vitest-environment jsdom
// The Card's datetimes in the time zone chosen in Settings → Language, with the browser in
// Los Angeles: its view shows them as a table's datetime column does, its edit form shows and reads
// them at the same time, and it draws again when the choice changes. Its own file, since it sets
// the process's time zone for all of it.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { cellTimeText } from '@microquant/model/core/utils/date-utils';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { formatFieldValue } from '../../shared/utils/record.ts';
import type { CardVizWidgetProps } from './config.ts';
import CardWidget from './widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const AT = new Date('2026-03-02T14:30:00Z');
const DAY = new Date('2026-03-02T00:00:00Z');
const TABLE: TableType = [
  { name: 'at', type: 'datetime', values: [AT] },
  { name: 'day', type: 'date', values: [DAY] },
];
const SETTINGS: CardVizWidgetProps['settings'] = {
  Fields: '',
  'Title Field': '',
  'Image Field': '',
  'Highlight Fields': [],
  'Hide Fields': [],
  Mode: 'read-only',
  'Allow Edit': true,
  Columns: '1',
  CSS: '',
};

// What the Card shows, and its edit form, in each setting, for 14:30 UTC with the browser in Los
// Angeles (06:30 there): under Automatic, UTC, as tables show it
const SETTINGS_SHOWN = [
  {
    timeZone: null,
    view: '2026-03-02 14:30:00',
    form: '03/02/2026 02:30:00 PM',
  },
  {
    timeZone: 'America/New_York',
    view: '2026-03-02 09:30:00',
    form: '03/02/2026 09:30:00 AM',
  },
  {
    timeZone: 'Asia/Tokyo',
    view: '2026-03-02 23:30:00',
    form: '03/02/2026 11:30:00 PM',
  },
];

describe('the Card in the chosen time zone, with the browser in Los Angeles', () => {
  const zone = process.env.TZ;
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    process.env.TZ = 'America/Los_Angeles';
  });

  afterAll(() => {
    process.env.TZ = zone;
  });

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

  function draw() {
    const sent: CardVizWidgetProps['outputs'][] = [];
    act(() =>
      root.render(
        <MantineProvider>
          <MantineEmotionProvider>
            <CardWidget
              label=""
              disabled={false}
              required={false}
              settings={SETTINGS}
              inputs={{ '': TABLE }}
              outputs={{ Record: [], 'Picked Row': [] }}
              onWidgetUpdate={(outputs) => sent.push(outputs)}
            />
          </MantineEmotionProvider>
        </MantineProvider>
      )
    );
    return sent;
  }

  /** A shown field's value. */
  const shown = (field: string) =>
    container.querySelectorAll(`[data-field="${field}"] p`)[1]?.textContent;
  const edit = () => {
    const button = [...container.querySelectorAll('button')].find(
      (b) =>
        b.getAttribute('aria-label') === 'Edit' ||
        b.textContent?.trim() === 'Edit'
    );
    expect(button).toBeTruthy();
    act(() => button!.click());
  };
  const input = (field: string) =>
    container.querySelector<HTMLInputElement>(`[data-field="${field}"] input`)
      ?.value;

  for (const { timeZone, view, form } of SETTINGS_SHOWN) {
    it(`shows a datetime as a table does, and a date as its UTC day, with ${timeZone ?? 'Automatic'}`, async () => {
      await chooseLocale({ ...ENGLISH, timeZone });
      expect(formatFieldValue({ name: 'at', type: 'datetime' }, AT)).toBe(
        cellTimeText(AT, 'YYYY-MM-DD HH:mm:ss', 'datetime')
      );
      draw();
      expect(shown('at')).toBe(view);
      expect(shown('day')).toBe('2026-03-02');
      edit();
      expect(input('at')).toBe(form);
    });
  }

  it('shows its view and its edit form at the same time in every setting', async () => {
    for (const timeZone of [null, 'America/New_York', 'Asia/Tokyo']) {
      await chooseLocale({ ...ENGLISH, timeZone });
      draw();
      const view = shown('at')!;
      edit();
      // 2026-03-02 09:30:00 and 03/02/2026 09:30:00 AM: the same hour and minute
      const hours = (text: string) =>
        text.match(/(\d\d):(\d\d):\d\d( [AP]M)?$/)!;
      const [, viewHour, viewMinute] = hours(view);
      const [, formHour, formMinute, half] = hours(input('at')!);
      expect([
        (Number(formHour) % 12) + (half === ' PM' ? 12 : 0),
        formMinute,
      ]).toEqual([Number(viewHour), viewMinute]);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  for (const { timeZone, typed, at } of [
    {
      timeZone: null,
      typed: '03/02/2026 04:15:00 PM',
      at: '2026-03-02T16:15:00Z',
    },
    {
      timeZone: 'Asia/Tokyo',
      typed: '03/02/2026 04:15:00 PM',
      at: '2026-03-02T07:15:00Z',
    },
  ]) {
    it(`reads a typed time in the zone it shows, with ${timeZone ?? 'Automatic'}`, async () => {
      await chooseLocale({ ...ENGLISH, timeZone });
      const sent = draw();
      edit();
      const element = container.querySelector<HTMLInputElement>(
        '[data-field="at"] input'
      )!;
      act(() => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value'
        )!.set!.call(element, typed);
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
      act(() => {
        element.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
        );
      });
      const save = [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Save'
      );
      act(() => save!.click());
      const record = sent.at(-1)!.Record;
      expect(record.find(({ name }) => name === 'at')?.values[0]).toEqual(
        new Date(at)
      );
    });
  }

  it('draws again when the time zone changes', async () => {
    draw();
    expect(shown('at')).toBe('2026-03-02 14:30:00');
    await act(() => chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' }));
    expect(shown('at')).toBe('2026-03-02 23:30:00');
    await act(() => chooseLocale(ENGLISH));
    expect(shown('at')).toBe('2026-03-02 14:30:00');
  });
});
