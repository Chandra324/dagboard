// Assistant's contract: AiChatService's methods, and FunctionService's SuggestFunctionCode.

import { Code, type RpcStatus } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { harness, type Connect } from './gateway.ts';
import { expectRejection, failWith, STATUS } from './values.ts';

const CHAT = 'mq.ai_chat.AiChatService';
const SUGGEST = 'mq.faasd.FunctionService/SuggestFunctionCode';
const THREAD = { id: 't1', name: 'Doubling', createdAt: '2026-10-18T09:00:00Z' };
const ANSWER = {
  id: 'm2', role: 'assistant', content: 'Here is a brick that doubles.', createdAt: '2026-10-18T09:00:05Z',
  operations: [{ type: 'create_function', id: '_private/double' }],
};
const RUNTIME = { org: '_root', bucket: 'lib', name: 'pyodide' };

// The conversation shown before the next question, as the client keeps it: with the ids, times and
// operations the backend gave it, and a field no message has, none of which are resent.
const SHOWN = [
  { id: 'm1', role: 'user', content: 'Write a brick that doubles', createdAt: '2026-10-18T09:00:00Z', previousResponseId: 'resp_1' },
  ANSWER,
];
const RESENT = [
  { role: 'user', content: 'Write a brick that doubles' },
  { role: 'assistant', content: 'Here is a brick that doubles.' },
];
const NEW_THREAD = { id: 't2', name: '', createdAt: '2026-10-18T10:00:00Z' };
const NEXT_ANSWER = { id: 'm4', role: 'assistant', content: 'Here is one that triples.', createdAt: '2026-10-18T10:00:05Z' };

const errorInfo = (reason: string, domain = 'mq.ai_chat') => ({ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain, metadata: {} });
// What AiChatService answers a thread it doesn't know, and a thread too long to ask in
const THREAD_NOT_FOUND: RpcStatus = { code: Code.NOT_FOUND, message: 'The supplied threadId was invalid', details: [errorInfo('THREAD_NOT_FOUND')] };
const THREAD_TOO_LONG: RpcStatus = { code: Code.RESOURCE_EXHAUSTED, message: 'The thread is too long', details: [errorInfo('THREAD_TOO_LONG')] };

export function assistantContract(connect: Connect): void {
  describe('Assistant', () => {
    const setup = harness(connect);

    it('createThread calls CreateThread with the first message', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${CHAT}/CreateThread`, () => ({ thread: THREAD }));
      await expect(backend.assistant.createThread('Write a brick that doubles')).resolves.toEqual({ thread: THREAD });
      expect(gateway.calls).toMatchObject([{ method: `${CHAT}/CreateThread`, body: { initialMessage: 'Write a brick that doubles' } }]);
    });

    it('ask calls AskQuestion, with the org in the mq-org metadata and without the history', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${CHAT}/AskQuestion`, () => ({ response: ANSWER, thread: THREAD }));
      await expect(backend.assistant.ask('t1', 'Write a brick that doubles', '_root', SHOWN)).resolves.toEqual({ response: ANSWER, thread: THREAD });
      expect(gateway.calls).toMatchObject([{ method: `${CHAT}/AskQuestion`, metadata: { 'mq-org': '_root' } }]);
      expect(gateway.calls[0]?.body).toEqual({ question: 'Write a brick that doubles', threadId: 't1' });
    });

    it("ask resends the history, as roles and text only, when the backend doesn't know the thread, and resolves with the new thread", async () => {
      const { backend, gateway } = setup();
      // A backend that lost thread t1, and rebuilds a thread from a history
      gateway.answer(`${CHAT}/AskQuestion`, ({ body }) => {
        if (!(body as { history?: unknown[] }).history?.length) {
          failWith(THREAD_NOT_FOUND)();
        }
        return { response: NEXT_ANSWER, thread: NEW_THREAD };
      });
      await expect(backend.assistant.ask('t1', 'And one that triples?', '_root', SHOWN)).resolves.toEqual({
        response: NEXT_ANSWER, thread: NEW_THREAD,
      });
      const calls = gateway.callsTo(`${CHAT}/AskQuestion`);
      expect(calls.map(({ body }) => body)).toEqual([
        { question: 'And one that triples?', threadId: 't1' },
        { question: 'And one that triples?', threadId: 't1', history: RESENT },
      ]);
      expect(calls.map(({ metadata }) => metadata['mq-org'])).toEqual(['_root', '_root']);
    });

    it('ask asks once, and rejects as the call did, without a history or on any other failure', async () => {
      const cases: [RpcStatus, typeof SHOWN][] = [
        [THREAD_NOT_FOUND, []],
        [STATUS, SHOWN],
        [{ ...THREAD_NOT_FOUND, details: [errorInfo('THREAD_NOT_FOUND', 'microquant.io')] }, SHOWN],
        [{ ...THREAD_NOT_FOUND, details: [] }, SHOWN],
        [THREAD_TOO_LONG, SHOWN],
        // As the monoserver answers until it has an assistant
        [{ code: Code.UNIMPLEMENTED, message: 'AskQuestion is not implemented', details: [] }, SHOWN],
      ];
      for (const [status, history] of cases) {
        const { backend, gateway } = setup();
        gateway.answer(`${CHAT}/AskQuestion`, failWith(status));
        await expectRejection(backend.assistant.ask('t1', 'And one that triples?', '_root', history), status);
        expect(gateway.calls).toHaveLength(1);
      }
    });

    it('ask resends once, and rejects as the resend did when it fails', async () => {
      for (const status of [THREAD_TOO_LONG, THREAD_NOT_FOUND]) {
        const { backend, gateway } = setup();
        gateway.answer(`${CHAT}/AskQuestion`, ({ body }) => failWith((body as { history?: unknown }).history ? status : THREAD_NOT_FOUND)());
        await expectRejection(backend.assistant.ask('t1', 'And one that triples?', '_root', SHOWN), status);
        expect(gateway.calls).toHaveLength(2);
      }
    });

    it('history calls GetChatHistory', async () => {
      const { backend, gateway } = setup();
      const history = { thread: THREAD, messages: [ANSWER] };
      gateway.answer(`${CHAT}/GetChatHistory`, () => history);
      await expect(backend.assistant.history('t1')).resolves.toEqual(history);
      expect(gateway.calls).toMatchObject([{ method: `${CHAT}/GetChatHistory`, body: { threadId: 't1' } }]);
    });

    it('suggestCode calls SuggestFunctionCode for the runtime', async () => {
      const { backend, gateway } = setup();
      const code = { functionId: '', code: 'def handle(x: float) -> float:\n    return 2 * x\n', runtimeEnvId: RUNTIME };
      gateway.answer(SUGGEST, () => code);
      await expect(backend.assistant.suggestCode('double a float', RUNTIME)).resolves.toEqual(code);
      expect(gateway.calls).toMatchObject([{ method: SUGGEST, body: { prompt: 'double a float', runtimeEnvId: RUNTIME } }]);
    });

    it('every method rejects with the Response of a failed call', async () => {
      const { backend, gateway } = setup();
      for (const method of ['CreateThread', 'AskQuestion', 'GetChatHistory']) {
        gateway.answer(`${CHAT}/${method}`, failWith(STATUS));
      }
      gateway.answer(SUGGEST, failWith(STATUS));
      await expectRejection(backend.assistant.createThread('hi'), STATUS);
      await expectRejection(backend.assistant.ask('t1', 'hi', '_root', SHOWN), STATUS);
      await expectRejection(backend.assistant.history('t1'), STATUS);
      await expectRejection(backend.assistant.suggestCode('hi', RUNTIME), STATUS);
    });
  });
}
