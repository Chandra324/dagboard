// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import type {
  Assistant,
  GetChatHistoryResponseJson,
} from '@microquant/api-core';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendProvider } from '../../backend/BackendProvider.tsx';
import {
  fakeBackend,
  type FakePorts,
} from '../../backend/fake-backend.ts';
import { queryClient } from '../../utils/queryClient.tsx';
import useAiChatStore from '../store/useAiChatStore.ts';
import useAiAskQuestion from './useAiAskQuestion.ts';
import useAiChatHistory from './useAiChatHistory.ts';
import useAiChatThreadCreator from './useAiChatThreadCreator.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const THREAD = { id: 't-1', title: 'Prices' };
const QUESTION = { id: 'm-1', role: 'user', content: 'Chart AAPL' };
const ANSWER = { id: 'm-2', role: 'assistant', content: 'Here it is' };
const NEW_THREAD = { id: 't-2', createdAt: '2026-10-18T10:00:00Z' };
const MINUTES_11 = 11 * 60 * 1000;

/** A failed call's rejection, as the gateway's client rejects: the Response, with a `google.rpc.Status` body. */
function rejection(code: number, status: number, reason?: string) {
  const details = reason
    ? [
        {
          '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
          reason,
          domain: 'mq.ai_chat',
        },
      ]
    : [];
  return new Response(JSON.stringify({ code, message: 'failed', details }), {
    status,
  });
}

const chat = (threadId: string) =>
  queryClient.getQueryData<GetChatHistoryResponseJson>([
    'chat-history',
    threadId,
  ]);

let root: Root;

/** Renders the hook under a backend made of the given ports, and returns what it returned last. */
function renderHook<T>(useHook: () => T, ports: FakePorts) {
  const result = {} as { current: T };
  function Probe() {
    result.current = useHook();
    return null;
  }
  act(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <BackendProvider backend={fakeBackend(ports)}>
          <Probe />
        </BackendProvider>
      </QueryClientProvider>
    )
  );
  return result;
}

/** Waits for the query to succeed, and for React to render its result. */
function settle(queryKey: unknown[]) {
  return act(async () => {
    await vi.waitFor(() =>
      expect(queryClient.getQueryState(queryKey)?.status).toBe('success')
    );
    // React Query tells its observers on a timeout, which this one follows
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  useAiChatStore.setState({ thread: undefined, threadTooLong: false });
  vi.useRealTimers();
});

describe('useAiChatThreadCreator', () => {
  it('starts a thread with its first message, and resolves with the thread', async () => {
    const createThread = vi.fn(async () => ({ thread: THREAD }));
    const result = renderHook(useAiChatThreadCreator, {
      assistant: { createThread },
    });

    let thread;
    await act(async () => {
      thread = await result.current.mutateAsync('Chart AAPL');
    });

    expect(thread).toEqual(THREAD);
    expect(createThread.mock.calls).toEqual([['Chart AAPL']]);
  });
});

describe('useAiAskQuestion', () => {
  /** Asks in the thread with the hook, and resolves with the answer, or the rejection. */
  async function askIn(
    result: { current: ReturnType<typeof useAiAskQuestion> },
    threadId: string,
    message: string
  ) {
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current
        .mutateAsync({ message, threadId, org: 'acme' })
        .catch((e: unknown) => e);
    });
    return outcome;
  }

  it('asks in the thread, with the conversation shown as its history, and adds the question and the answer to it', async () => {
    const ask = vi.fn<Assistant['ask']>(async () => ({
      response: ANSWER,
      thread: THREAD,
    }));
    queryClient.setQueryData<GetChatHistoryResponseJson>(
      ['chat-history', 't-1'],
      { thread: THREAD, messages: [QUESTION, ANSWER] }
    );
    const result = renderHook(useAiAskQuestion, { assistant: { ask } });

    await askIn(result, 't-1', 'And MSFT?');

    expect(ask.mock.calls).toEqual([
      ['t-1', 'And MSFT?', 'acme', [QUESTION, ANSWER]],
    ]);
    expect(chat('t-1')).toEqual({
      thread: THREAD,
      messages: [
        QUESTION,
        ANSWER,
        expect.objectContaining({ role: 'user', content: 'And MSFT?' }),
        ANSWER,
      ],
    });
  });

  it('leaves the questions without an answer out of the history, the one being asked included', async () => {
    const ask = vi.fn<Assistant['ask']>(async () => ({
      response: ANSWER,
      thread: THREAD,
    }));
    const failed = { id: 'm-3', role: 'user', content: 'And IBM?' };
    queryClient.setQueryData<GetChatHistoryResponseJson>(
      ['chat-history', 't-1'],
      // CreateThread's copy of the first question, then a question whose call failed
      { thread: THREAD, messages: [QUESTION, QUESTION, ANSWER, failed] }
    );
    const result = renderHook(useAiAskQuestion, { assistant: { ask } });

    await askIn(result, 't-1', 'And MSFT?');

    expect(ask.mock.calls[0]![3]).toEqual([QUESTION, ANSWER]);
  });

  it('sends the question itself as the history when nothing before it was answered', async () => {
    const ask = vi.fn<Assistant['ask']>(async () => ({
      response: ANSWER,
      thread: THREAD,
    }));
    queryClient.setQueryData<GetChatHistoryResponseJson>(
      ['chat-history', 't-1'],
      { thread: THREAD, messages: [QUESTION] }
    );
    const result = renderHook(useAiAskQuestion, { assistant: { ask } });

    await askIn(result, 't-1', 'Chart AAPL');

    expect(ask.mock.calls[0]![3]).toEqual([
      { role: 'user', content: 'Chart AAPL' },
    ]);
  });

  it('moves the conversation to the thread the server answered in, and asks the next question there', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const answer = { id: 'm-4', role: 'assistant', content: 'Here is MSFT' };
    const ask = vi.fn<Assistant['ask']>(async () => ({
      response: answer,
      thread: NEW_THREAD,
    }));
    useAiChatStore.getState().setThread(THREAD);
    queryClient.setQueryData<GetChatHistoryResponseJson>(
      ['chat-history', 't-1'],
      { thread: THREAD, messages: [QUESTION, ANSWER] }
    );
    const result = renderHook(useAiAskQuestion, { assistant: { ask } });

    await askIn(result, 't-1', 'And MSFT?');

    const moved = [
      QUESTION,
      ANSWER,
      expect.objectContaining({ role: 'user', content: 'And MSFT?' }),
      answer,
    ];
    expect(useAiChatStore.getState().thread).toEqual(NEW_THREAD);
    expect(chat('t-2')).toEqual({ thread: NEW_THREAD, messages: moved });
    expect(chat('t-1')).toBeUndefined();
    // Kept with no one looking at it
    act(() => vi.advanceTimersByTime(MINUTES_11));
    expect(chat('t-2')).toEqual({ thread: NEW_THREAD, messages: moved });

    await askIn(result, 't-2', 'And IBM?');
    act(() => vi.runOnlyPendingTimers());

    expect(ask.mock.calls[1]).toEqual(['t-2', 'And IBM?', 'acme', moved]);
  });

  it('ends a thread too long to ask in, so the next question starts a new one', async () => {
    const tooLong = rejection(8, 429, 'THREAD_TOO_LONG');
    const ask = vi.fn<Assistant['ask']>(async () => Promise.reject(tooLong));
    useAiChatStore.getState().setThread(THREAD);
    const result = renderHook(useAiAskQuestion, { assistant: { ask } });

    await expect(askIn(result, 't-1', 'And MSFT?')).resolves.toBe(tooLong);

    expect(useAiChatStore.getState()).toMatchObject({
      thread: THREAD,
      threadTooLong: true,
    });
    useAiChatStore.getState().setThread(NEW_THREAD);
    expect(useAiChatStore.getState().threadTooLong).toBe(false);
  });

  it('keeps the thread after any other failure', async () => {
    const ask = vi.fn<Assistant['ask']>(async () =>
      Promise.reject(rejection(13, 500))
    );
    useAiChatStore.getState().setThread(THREAD);
    const result = renderHook(useAiAskQuestion, { assistant: { ask } });

    await askIn(result, 't-1', 'And MSFT?');

    expect(useAiChatStore.getState()).toMatchObject({
      thread: THREAD,
      threadTooLong: false,
    });
  });
});

describe('useAiChatHistory', () => {
  it("reads the thread's history", async () => {
    const history = vi.fn(async () => ({
      thread: THREAD,
      messages: [QUESTION, ANSWER],
    }));
    const result = renderHook(() => useAiChatHistory('t-1'), {
      assistant: { history },
    });

    await settle(['chat-history', 't-1']);

    expect(result.current.data).toEqual({
      thread: THREAD,
      messages: [QUESTION, ANSWER],
    });
    expect(history.mock.calls).toEqual([['t-1']]);
    expect(queryClient.getQueryData(['chat-history', 't-1'])).toBe(
      result.current.data
    );
  });

  it('keeps the conversation for the life of the page, without reading it again', async () => {
    const history = vi.fn(async () => ({
      thread: THREAD,
      messages: [QUESTION, ANSWER],
    }));
    renderHook(() => useAiChatHistory('t-1'), { assistant: { history } });
    await settle(['chat-history', 't-1']);

    // Closing the assistant leaves the conversation with no one looking at it
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    act(() => root.unmount());
    vi.advanceTimersByTime(MINUTES_11);
    vi.useRealTimers();
    expect(chat('t-1')).toEqual({
      thread: THREAD,
      messages: [QUESTION, ANSWER],
    });

    root = createRoot(document.createElement('div'));
    const result = renderHook(() => useAiChatHistory('t-1'), {
      assistant: { history },
    });
    expect(result.current.data).toEqual({
      thread: THREAD,
      messages: [QUESTION, ANSWER],
    });
    expect(history).toHaveBeenCalledTimes(1);
  });

  it('reads nothing without a thread', () => {
    const history = vi.fn();
    const result = renderHook(() => useAiChatHistory(undefined), {
      assistant: { history },
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(history).not.toHaveBeenCalled();
  });
});
