import { Code, errorResponse } from '@microquant/api-core';
import {
  AI_KEY_ERROR_DOMAIN,
  AI_KEY_REFUSED,
  AI_TOOLS_FAILED,
} from '@microquant/contracts/assistant';
import {
  EMPTY_REPO,
  GIT_HOSTS_ERROR_DOMAIN,
} from '@microquant/contracts/bundles';
import {
  BROWSER_STORAGE_ERROR_DOMAIN,
  STORAGE_FULL,
} from '@microquant/contracts/storage';
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
  PSEUDO_LOCALE,
} from '@microquant/model/core/i18n/locale';
import { pseudoLocalize } from '@microquant/model/core/i18n/pseudo';
import { describe, expect, it } from 'vitest';

import {
  assistantFailureMessage,
  isAiKeyRefused,
  isStorageFull,
  readableMessage,
  rejectionMessage,
} from './errors.ts';

const NO_KEY = 'The assistant needs your AI key. Add it in the settings.';

const info = (reason: string, domain = AI_KEY_ERROR_DOMAIN) => [
  {
    '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
    reason,
    domain,
    metadata: {},
  },
];

describe('assistantFailureMessage', () => {
  it("gives the backend's message for FAILED_PRECONDITION, as a rejection or as a stream's status", async () => {
    const status = {
      code: Code.FAILED_PRECONDITION,
      message: NO_KEY,
      details: [],
    };

    await expect(assistantFailureMessage(errorResponse(status))).resolves.toBe(
      NO_KEY
    );
    await expect(assistantFailureMessage(status)).resolves.toBe(NO_KEY);
    // The gateway's client rejects with the Response alone
    await expect(
      assistantFailureMessage(
        new Response(JSON.stringify(status), { status: 400 })
      )
    ).resolves.toBe(NO_KEY);
  });

  it.each([
    [
      Code.PERMISSION_DENIED,
      'The AI vendor refused the key for this request.',
      [],
    ],
    [
      Code.RESOURCE_EXHAUSTED,
      "The AI vendor's rate limit was reached. Try again in a moment.",
      [],
    ],
    [
      Code.UNAVAILABLE,
      "Couldn't reach the AI vendor. Check the connection, and try again.",
      [],
    ],
    [
      Code.UNAUTHENTICATED,
      'The AI vendor refused the key. Check it, or set another.',
      info(AI_KEY_REFUSED),
    ],
    [
      Code.INTERNAL,
      'The assistant stopped after save_dagboard failed 3 times: no such brick',
      info(AI_TOOLS_FAILED),
    ],
  ])(
    "gives the backend's message for %i, which it writes for people",
    async (code, message, details) => {
      await expect(
        assistantFailureMessage(errorResponse({ code, message, details }))
      ).resolves.toBe(message);
    }
  );

  it('gives nothing for any other failure', async () => {
    for (const status of [
      { code: Code.INTERNAL, message: 'boom', details: [] },
      // A reason in another domain doesn't make INTERNAL's message one for people
      {
        code: Code.INTERNAL,
        message: 'boom',
        details: info(AI_TOOLS_FAILED, 'other'),
      },
      // ai-assistant's, without a caller
      { code: Code.UNAUTHENTICATED, message: 'no caller', details: [] },
      {
        code: Code.UNKNOWN,
        message: 'The AI vendor answered HTTP 418',
        details: [],
      },
      { code: Code.FAILED_PRECONDITION, message: '', details: [] },
    ]) {
      await expect(
        assistantFailureMessage(errorResponse(status)),
        status.message
      ).resolves.toBeUndefined();
    }
    await expect(
      assistantFailureMessage(new Error('aborted'))
    ).resolves.toBeUndefined();
  });
});

describe('isAiKeyRefused', () => {
  it('reads AI_KEY_REFUSED, in the monoserver key errors’ domain', async () => {
    const refused = (details: unknown[]) =>
      errorResponse({
        code: Code.UNAUTHENTICATED,
        message: 'refused',
        details,
      });
    await expect(isAiKeyRefused(refused(info(AI_KEY_REFUSED)))).resolves.toBe(
      true
    );
    await expect(
      isAiKeyRefused(refused(info(AI_KEY_REFUSED, 'mq.ai_chat')))
    ).resolves.toBe(false);
    await expect(isAiKeyRefused(refused([]))).resolves.toBe(false);
  });
});

const OFFLINE =
  "The app couldn't reach the server, as when you're offline. Check your connection, then try again.";

describe('rejectionMessage', () => {
  it("says the server couldn't be reached for each browser's own message for a request with no answer", async () => {
    for (const raw of [
      'Failed to fetch',
      'NetworkError when attempting to fetch resource.',
      'Load failed',
    ]) {
      await expect(rejectionMessage(new TypeError(raw))).resolves.toBe(OFFLINE);
      // as a monoserver call that fetched passes it on, in its status
      await expect(
        rejectionMessage(
          errorResponse({ code: Code.UNKNOWN, message: raw, details: [] })
        )
      ).resolves.toBe(OFFLINE);
    }
    expect(readableMessage('TypeError: Failed to fetch')).toBe(OFFLINE);
  });

  it('keeps every other message as it is, one that only holds those words too', async () => {
    await expect(
      rejectionMessage(new Error('could not read index.json: Failed to fetch'))
    ).resolves.toBe('could not read index.json: Failed to fetch');
    await expect(
      rejectionMessage(
        errorResponse({ code: Code.NOT_FOUND, message: 'No such dagboard', details: [] })
      )
    ).resolves.toBe('No such dagboard');
    await expect(rejectionMessage('nothing')).resolves.toBe(
      'Something went wrong. Try again.'
    );
  });

  it("says a git host's repo is empty in the app's language, from its ErrorInfo", async () => {
    const empty = (metadata: Record<string, string>) =>
      errorResponse({
        code: Code.FAILED_PRECONDITION,
        message: 'The repo github.com/ada/empty is empty: it has no commit yet.',
        details: [
          {
            '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
            reason: EMPTY_REPO,
            domain: GIT_HOSTS_ERROR_DOMAIN,
            metadata,
          },
        ],
      });
    addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));
    await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
    try {
      const said = await rejectionMessage(empty({ repo: 'github.com/ada/empty' }));
      expect(said).not.toContain('is empty');
      expect(said).toMatch(/^\[.+ github\.com\/ada\/empty .+~+\]$/);
      // Without the repo it names, the backend's own message
      await expect(rejectionMessage(empty({}))).resolves.toBe(
        'The repo github.com/ada/empty is empty: it has no commit yet.'
      );
    } finally {
      await chooseLocale(ENGLISH);
    }
    await expect(
      rejectionMessage(empty({ repo: 'gitlab.com/team/empty' }))
    ).resolves.toBe('The repo gitlab.com/team/empty is empty: it has no commit yet.');
  });
});

describe('a write the browser has no storage for', () => {
  const STORAGE_FULL_TEXT =
    'The browser has run out of storage for this site. Free up space on the device, or use a normal window instead of a private one, then try again.';
  const full = () =>
    errorResponse({
      code: Code.RESOURCE_EXHAUSTED,
      message: 'The browser has run out of storage for this site.',
      details: info(STORAGE_FULL, BROWSER_STORAGE_ERROR_DOMAIN),
    });

  it('reads as the app says it, from the backend\'s STORAGE_FULL or the browser\'s own QuotaExceededError', async () => {
    await expect(rejectionMessage(full())).resolves.toBe(STORAGE_FULL_TEXT);
    // IndexedDB's, with no message
    const quota = new DOMException('', 'QuotaExceededError');
    await expect(rejectionMessage(quota)).resolves.toBe(STORAGE_FULL_TEXT);
    await expect(isStorageFull(quota)).resolves.toBe(true);
    // The same reason in another domain is another refusal
    await expect(
      isStorageFull(
        errorResponse({
          code: Code.RESOURCE_EXHAUSTED,
          message: 'full',
          details: info(STORAGE_FULL, 'elsewhere'),
        })
      )
    ).resolves.toBe(false);
  });

  it("is in the app's language", async () => {
    addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));
    await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
    try {
      const said = await rejectionMessage(full());
      expect(said).not.toContain('run out of storage');
      expect(said).toMatch(/^\[.+~+\]$/);
    } finally {
      await chooseLocale(ENGLISH);
    }
  });
});
