import { Code, errorResponse } from '@microquant/api-core';
import { describe, expect, it } from 'vitest';
import { messageOf } from '../src/errors.ts';
import { textOf } from '../src/mcp-app/bridge.ts';

describe('the shared helpers', () => {
  it("gives an error's message, or any other value as text", () => {
    expect(messageOf(new TypeError('bad type'))).toBe('bad type');
    expect(messageOf('plain')).toBe('plain');
    expect(messageOf(42)).toBe('42');
    expect(messageOf(null)).toBe('null');
  });

  it("gives a port call's rejection the message of the status it carries, else its HTTP status", () => {
    expect(messageOf(errorResponse({ code: Code.UNAVAILABLE, message: 'The monoserver stopped', details: [] }))).toBe('The monoserver stopped');
    expect(messageOf(new Response(null, { status: 502, statusText: 'Bad Gateway' }))).toBe('HTTP 502 Bad Gateway');
  });

  it("says the server couldn't be reached for a browser's own message for a request with no answer, as an error or a status", () => {
    const offline = "The app couldn't reach the server, as when you're offline. Check your connection, then try again.";
    expect(messageOf(new TypeError('Failed to fetch'))).toBe(offline);
    expect(messageOf(errorResponse({ code: Code.UNKNOWN, message: 'Load failed', details: [] }))).toBe(offline);
    expect(messageOf(new Error('Failed to fetch the plan'))).toBe('Failed to fetch the plan');
  });

  it("gives a tool result's text blocks, one per line, trimmed", () => {
    expect(textOf({ content: [{ type: 'text', text: ' first' }, { type: 'image' }, { type: 'text', text: 'second\n' }] })).toBe('first\n\nsecond');
    expect(textOf({})).toBe('');
  });
});
