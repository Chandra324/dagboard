// A browser's storage in memory: a device whose tabs share one localStorage, each with its own
// sessionStorage, and each hearing the other tabs' changes to localStorage as `storage` events, as
// a window does.

import type { KeyStorage, KeyStore } from '../src/index.ts';

export class MemoryStorage implements KeyStore {
  readonly items: Map<string, string>;
  private readonly changed: (key: string, newValue: string | null) => void;

  constructor(items = new Map<string, string>(), changed: (key: string, newValue: string | null) => void = () => undefined) {
    this.items = items;
    this.changed = changed;
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    const old = this.getItem(key);
    this.items.set(key, String(value));
    if (old !== value) {
      this.changed(key, value);
    }
  }

  removeItem(key: string): void {
    if (this.items.delete(key)) {
      this.changed(key, null);
    }
  }
}

export interface Tab extends KeyStorage {
  session: MemoryStorage;
  local: MemoryStorage;
  events: EventTarget;
}

export class Device {
  /** localStorage's items, which every tab shares. */
  readonly local = new Map<string, string>();
  private readonly tabs: EventTarget[] = [];

  /** A new tab, with an empty sessionStorage. */
  tab(): Tab {
    const events = new EventTarget();
    this.tabs.push(events);
    const local = new MemoryStorage(this.local, (key, newValue) => {
      for (const other of this.tabs.filter((tab) => tab !== events)) {
        other.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }));
      }
    });
    return { session: new MemoryStorage(), local, events };
  }

  /** Every tab hears that localStorage was cleared, as when the site's data is cleared. */
  clear(): void {
    this.local.clear();
    for (const tab of this.tabs) {
      tab.dispatchEvent(Object.assign(new Event('storage'), { key: null, newValue: null }));
    }
  }
}
