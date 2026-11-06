// Settings → AI clients: whether the user lets the AI apps on their computer use
// this workspace, through the relay of dagboard.ai's MCP server, which is off by default; the
// relay's port, 8787 by default; and the token that pairing this browser with the server gave.
// They're kept in this browser's localStorage, at the app's origin, so every tab of the app
// follows them, and a change in one tab applies in the others at once. The token stays there: it
// never goes in the workspace, a bundle, a folder or a cloud copy.
import { DEFAULT_RELAY_PORT } from '@microquant/contracts/mcp-relay';
import { useSyncExternalStore } from 'react';

/** Where this browser keeps each setting: `on`, or nothing for off; the port, or nothing for the default; and the token, once paired. */
export const LOCAL_AI_KEYS = {
  on: 'microquant.localAi',
  port: 'microquant.localAi.port',
  token: 'microquant.localAi.token',
} as const;

export interface LocalAiSettings {
  /** Whether local AI apps may use the workspace. */
  on: boolean;
  /** The relay's port. */
  port: number;
  /** The token that pairing gave, if this browser is paired. */
  token?: string;
}

/** A change to the settings: null forgets the token. */
interface LocalAiChange {
  on?: boolean;
  port?: number;
  token?: string | null;
}

export interface LocalAiStore {
  /** The settings, the same object until they change. */
  read(): LocalAiSettings;
  set(change: LocalAiChange): void;
  /** Calls `listener` after each change, here or in another tab. Returns what stops it. */
  subscribe(listener: () => void): () => void;
}

/** Whether `port` can be the relay's. */
export const isRelayPort = (port: number): boolean => Number.isInteger(port) && port >= 1 && port <= 65535;

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Events = Pick<Window, 'addEventListener' | 'removeEventListener'>;

function windowStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    // A browser that blocks the site's storage
    return undefined;
  }
}

/**
 * The settings in `storage`, the window's localStorage by default, whose `storage` events on
 * `events` are another tab's changes. Without storage, they're kept for this page only.
 */
export function localAiStore(storage: Storage | undefined = windowStorage(), events: Events | undefined = globalThis.window): LocalAiStore {
  const memory = new Map<string, string>();
  const get = (key: string): string | null => {
    try {
      return storage === undefined ? (memory.get(key) ?? null) : storage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  };
  const put = (key: string, value: string | null) => {
    if (value === null) {
      memory.delete(key);
    } else {
      memory.set(key, value);
    }
    try {
      if (value === null) {
        storage?.removeItem(key);
      } else {
        storage?.setItem(key, value);
      }
    } catch {
      // A full or refused storage keeps it for this page
    }
  };
  const listeners = new Set<() => void>();
  let last: LocalAiSettings | undefined;

  const read = (): LocalAiSettings => {
    const port = Number(get(LOCAL_AI_KEYS.port) ?? DEFAULT_RELAY_PORT);
    const token = get(LOCAL_AI_KEYS.token) || undefined;
    const settings: LocalAiSettings = {
      on: get(LOCAL_AI_KEYS.on) === 'on',
      port: isRelayPort(port) ? port : DEFAULT_RELAY_PORT,
      ...(token !== undefined && { token }),
    };
    if (last?.on !== settings.on || last.port !== settings.port || last.token !== settings.token) {
      last = settings;
    }
    return last;
  };

  const notify = () => listeners.forEach((listener) => listener());
  const fromOtherTab = (event: Event) => {
    const { key } = event as StorageEvent;
    if (key === null || Object.values<string>(LOCAL_AI_KEYS).includes(key)) {
      notify();
    }
  };

  return {
    read,
    set({ on, port, token }) {
      if (on !== undefined) {
        put(LOCAL_AI_KEYS.on, on ? 'on' : null);
      }
      if (port !== undefined && isRelayPort(port)) {
        put(LOCAL_AI_KEYS.port, port === DEFAULT_RELAY_PORT ? null : String(port));
      }
      if (token !== undefined) {
        put(LOCAL_AI_KEYS.token, token);
      }
      notify();
    },
    subscribe(listener) {
      if (listeners.size === 0) {
        events?.addEventListener('storage', fromOtherTab);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          events?.removeEventListener('storage', fromOtherTab);
        }
      };
    },
  };
}

/** The settings in `store`, which render again when they change, here or in another tab. */
export function useLocalAiSettings(store: LocalAiStore): LocalAiSettings {
  return useSyncExternalStore(store.subscribe, store.read);
}
