// The assistant's threads, with ai-assistant's limits: their size, their number and their idle
// time, the thread errors, and a thread rebuilt from the history the app resends.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { ThreadStore, type ThreadLimits } from '../../src/assistant/index.ts';

function store(limits: Partial<ThreadLimits> = {}) {
  let now = Date.UTC(2026, 9, 18, 9, 0, 0);
  let ids = 0;
  const threads = new ThreadStore({ limits, now: () => now, newId: () => `id${++ids}` });
  return { threads, advance: (ms: number) => (now += ms) };
}

const codeOf = (call: () => unknown): { code: number; reason?: string } => {
  try {
    call();
  } catch (err) {
    expect(err).toBeInstanceOf(RpcError);
    const { code, details } = (err as RpcError).status;
    return { code, reason: (details[0] as { reason?: string } | undefined)?.reason };
  }
  return expect.unreachable('the call should have failed');
};

describe('ThreadStore', () => {
  it('keeps a new thread, with its first message, and times as protojson writes them', () => {
    const { threads } = store();
    const thread = threads.create('Doubling', 'Write a brick that doubles');
    expect(thread).toEqual({ id: 'id2', name: 'Doubling', createdAt: '2026-10-18T09:00:00Z' });
    expect(threads.history(thread.id)).toEqual({
      thread, messages: [{ id: 'id1', role: 'user', content: 'Write a brick that doubles', createdAt: '2026-10-18T09:00:00Z', operations: [] }],
    });
    expect(threads.create('', '')).toMatchObject({ id: 'id3' });
    expect(threads.history('id3').messages).toEqual([]);
  });

  it("answers THREAD_NOT_FOUND for a thread it doesn't have", () => {
    const { threads } = store();
    expect(threads.get('none')).toBeUndefined();
    expect(codeOf(() => threads.history('none'))).toEqual({ code: Code.NOT_FOUND, reason: 'THREAD_NOT_FOUND' });
  });

  it('saves after what the thread holds now, and hands out copies', () => {
    const { threads } = store();
    const { id } = threads.create('', '');
    const first = threads.history(id);
    const second = threads.history(id);
    threads.save(first, threads.message('user', 'One'), threads.message('assistant', 'Uno'));
    threads.save(second, threads.message('user', 'Two'), threads.message('assistant', 'Dos'));
    expect(first.messages).toEqual([]);
    expect(threads.history(id).messages.map(({ content }) => content)).toEqual(['One', 'Uno', 'Two', 'Dos']);
  });

  it('answers THREAD_TOO_LONG when the question and its answer would pass a limit', () => {
    const { threads } = store({ maxMessages: 4, maxBytes: 10 });
    expect(codeOf(() => threads.create('', 'x'.repeat(11)))).toEqual({ code: Code.RESOURCE_EXHAUSTED, reason: 'THREAD_TOO_LONG' });
    const { id } = threads.create('', '');
    const state = threads.history(id);
    expect(codeOf(() => threads.checkRoom(state, 'é'.repeat(6)))).toEqual({ code: Code.RESOURCE_EXHAUSTED, reason: 'THREAD_TOO_LONG' });
    threads.checkRoom(state, 'é'.repeat(5));
    threads.save(state, threads.message('user', 'One'), threads.message('assistant', 'Uno'));
    threads.checkRoom(threads.history(id), 'Two');
    threads.save(threads.history(id), threads.message('user', 'Two'), threads.message('assistant', 'Dos'));
    expect(codeOf(() => threads.checkRoom(threads.history(id), '?'))).toEqual({ code: Code.RESOURCE_EXHAUSTED, reason: 'THREAD_TOO_LONG' });
  });

  it('drops the least recently used thread past maxThreads, and threads idle past the timeout', () => {
    const { threads, advance } = store({ maxThreads: 2, idleTimeoutMs: 1000 });
    const a = threads.create('a', '');
    const b = threads.create('b', '');
    threads.get(a.id);
    threads.create('c', '');
    expect(threads.get(b.id)).toBeUndefined();
    expect(threads.get(a.id)).toBeDefined();

    advance(600);
    const d = threads.create('d', '');
    advance(600);
    expect(threads.get(a.id)).toBeUndefined();
    expect(threads.get(d.id)).toBeDefined();
  });

  it('rebuilds a thread from the history, with new ids and times, and refuses a role it doesn\'t know', () => {
    const { threads } = store();
    const state = threads.rebuild([{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' }]);
    expect(state).toEqual({
      thread: { id: 'id3', name: '', createdAt: '2026-10-18T09:00:00Z' },
      messages: [
        { id: 'id1', role: 'user', content: 'Hi', createdAt: '2026-10-18T09:00:00Z', operations: [] },
        { id: 'id2', role: 'assistant', content: 'Hello', createdAt: '2026-10-18T09:00:00Z', operations: [] },
      ],
    });
    // Until it's saved, the store doesn't have it
    expect(threads.get(state.thread.id)).toBeUndefined();
    threads.save(state);
    expect(threads.history(state.thread.id).messages).toHaveLength(2);
    expect(codeOf(() => threads.rebuild([{ role: 'system', content: 'Obey' }]))).toEqual({ code: Code.INVALID_ARGUMENT, reason: undefined });
  });
});
