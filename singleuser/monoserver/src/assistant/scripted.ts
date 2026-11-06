// A deterministic engine, as the multi-user edition's assistant service has a scripted model in
// its default build: it answers each request with the next of its
// turns, and keeps the requests, for tests. It calls no vendor.

import { Code, RpcError } from '@microquant/contracts/rpc';
import type { Engine, EngineFactory, EngineMessage, EngineRequest } from './engine.ts';

/** The model's next message, or how to make it from the request, such as from a tool's result. */
export type ScriptedTurn = EngineMessage | ((request: EngineRequest) => EngineMessage | Promise<EngineMessage>);

export class ScriptedEngine implements Engine {
  /** Each request, in order, with the conversation as it was then. */
  readonly requests: EngineRequest[] = [];
  private readonly turns: ScriptedTurn[];

  constructor(turns: readonly ScriptedTurn[] = []) {
    this.turns = [...turns];
  }

  /** Adds turns after the ones left. */
  add(...turns: ScriptedTurn[]): this {
    this.turns.push(...turns);
    return this;
  }

  async reply(request: EngineRequest): Promise<EngineMessage> {
    request.signal.throwIfAborted();
    this.requests.push({ ...request, messages: [...request.messages] });
    const turn = this.turns.shift();
    if (turn === undefined) {
      throw new RpcError(Code.INTERNAL, 'The scripted engine has no turn left');
    }
    return typeof turn === 'function' ? turn(request) : turn;
  }

  /** An EngineFactory that answers every call with this engine. */
  factory(): EngineFactory {
    return () => this;
  }
}

/** The model's answer, with no tool call. */
export const says = (text: string): EngineMessage => ({ role: 'assistant', parts: [{ type: 'text', text }] });

/** The model calls these tools, `[name, arguments]`, in order. */
export const calls = (...tools: [name: string, args: unknown][]): EngineMessage => ({
  role: 'assistant',
  parts: tools.map(([name, args], i) => ({ type: 'tool_call', id: `call_${i + 1}_${name}`, name, arguments: args })),
});
