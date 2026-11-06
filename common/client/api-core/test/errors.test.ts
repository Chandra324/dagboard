// The rejection a failed call gives, as the gateway's generated client gives it.

import { describe, expect, it } from 'vitest';
import { Code, errorInfoOfRejection, errorResponse, httpStatusFromCode, statusOfRejection } from '../src/errors.ts';

const status = { code: Code.NOT_FOUND, message: 'object not found', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo' }] };

describe('errorResponse', () => {
  it("is a Response with the gateway's HTTP status, the status as its JSON body, and the status in `error`", async () => {
    const response = errorResponse(status);
    expect(response).toBeInstanceOf(Response);
    expect(response.status).toBe(404);
    expect(response.ok).toBe(false);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.error).toEqual(status);
    expect(response.data).toBeNull();
    expect(await response.json()).toEqual(status);
  });
});

describe('httpStatusFromCode', () => {
  it("maps codes as grpc-gateway's HTTPStatusFromCode does", () => {
    expect(Object.values(Code).map(httpStatusFromCode)).toEqual([
      200, 499, 500, 400, 504, 404, 409, 403, 429, 400, 409, 400, 501, 500, 503, 500, 401,
    ]);
    expect(httpStatusFromCode(99)).toBe(500);
  });
});

describe('statusOfRejection', () => {
  it("reads the status from an errorResponse, a gateway Response's body, or a stream's thrown status", async () => {
    expect(await statusOfRejection(errorResponse(status))).toEqual(status);
    expect(await statusOfRejection(new Response(JSON.stringify(status), { status: 404 }))).toEqual(status);
    expect(await statusOfRejection(status)).toEqual(status);
  });

  it('resolves to undefined for anything else', async () => {
    expect(await statusOfRejection(new Error('aborted'))).toBeUndefined();
    expect(await statusOfRejection(new Response('not json', { status: 502 }))).toBeUndefined();
    expect(await statusOfRejection(undefined)).toBeUndefined();
  });

  it("leaves a Response's body unread", async () => {
    const response = new Response(JSON.stringify(status), { status: 404 });
    await statusOfRejection(response);
    expect(await response.json()).toEqual(status);
  });
});

describe('errorInfoOfRejection', () => {
  const info = { '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'THREAD_NOT_FOUND', domain: 'mq.ai_chat', metadata: {} };
  const notFound = { code: Code.NOT_FOUND, message: 'no such thread', details: [{ '@type': 'type.googleapis.com/google.rpc.DebugInfo' }, info] };

  it("reads the reason and domain from the status's ErrorInfo, wherever statusOfRejection finds the status", async () => {
    const expected = { reason: 'THREAD_NOT_FOUND', domain: 'mq.ai_chat' };
    expect(await errorInfoOfRejection(errorResponse(notFound))).toEqual(expected);
    expect(await errorInfoOfRejection(new Response(JSON.stringify(notFound), { status: 404 }))).toEqual(expected);
    expect(await errorInfoOfRejection(notFound)).toEqual(expected);
  });

  it('reads its metadata too, when it has some', async () => {
    const refused = { ...notFound, details: [{ ...info, metadata: { source: 'workspace', bricks: 'rates/fx.convert' } }] };
    expect(await errorInfoOfRejection(refused)).toEqual({
      reason: 'THREAD_NOT_FOUND',
      domain: 'mq.ai_chat',
      metadata: { source: 'workspace', bricks: 'rates/fx.convert' },
    });
  });

  it('resolves to undefined without an ErrorInfo, or without a status', async () => {
    expect(await errorInfoOfRejection(errorResponse(status))).toBeUndefined();
    expect(await errorInfoOfRejection(errorResponse({ ...notFound, details: [] }))).toBeUndefined();
    expect(await errorInfoOfRejection(new Response('not json', { status: 502 }))).toBeUndefined();
    expect(await errorInfoOfRejection(new Error('aborted'))).toBeUndefined();
  });
});
