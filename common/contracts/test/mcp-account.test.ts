// The hosted MCP endpoint's account tools: names of their own beside the endpoint's tools,
// the writes the user confirms, and the readers of the answer's account part and of a dagboard to
// save, which take only what's well formed.
import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_APP_TOOL_LIST, ACCOUNT_APP_TOOLS, ACCOUNT_OPERATIONS, ACCOUNT_TOOLS, accountOperation, MAX_ACCOUNT_BRICKS, readAccountAnswer, readAccountDagboard,
} from '../src/mcp-account.ts';
import { confirmedInApp, ENDPOINT_OPERATIONS } from '../src/mcp-app.ts';

const DAGBOARD = { resource_id: 'Prices', dagboard_json: '{}', bricks: [{ name: 'double', code: 'def handle(): ...' }] };

describe("the account's tools", () => {
  it("have names of their own, and the user confirms their writes, but the list's and the open's", () => {
    const names = [...ACCOUNT_OPERATIONS.map(({ name }) => name), ...ACCOUNT_APP_TOOL_LIST.map(({ name }) => name)];
    expect(names).toEqual([...Object.values(ACCOUNT_TOOLS), ...Object.values(ACCOUNT_APP_TOOLS)]);
    for (const name of names) expect(ENDPOINT_OPERATIONS.some((operation) => operation.name === name), name).toBe(false);
    expect(ACCOUNT_OPERATIONS.filter(confirmedInApp).map(({ name }) => name)).toEqual([ACCOUNT_TOOLS.rename, ACCOUNT_TOOLS.delete]);
    expect(accountOperation(ACCOUNT_TOOLS.open)?.inputSchema).toMatchObject({ required: ['resource_id'] });
    expect(accountOperation('save_dagboard')).toBeUndefined();
  });

  it('read a dagboard to save, with its bricks, and nothing else', () => {
    expect(readAccountDagboard({ ...DAGBOARD, more: 1 })).toEqual(DAGBOARD);
    expect(readAccountDagboard({ ...DAGBOARD, bricks: [] })).toEqual({ ...DAGBOARD, bricks: [] });
    for (const bad of [null, [], { ...DAGBOARD, resource_id: '' }, { ...DAGBOARD, dagboard_json: {} }, { ...DAGBOARD, bricks: [{ name: 'x' }] }, { ...DAGBOARD, bricks: Array(MAX_ACCOUNT_BRICKS + 1).fill(DAGBOARD.bricks[0]) }]) {
      expect(readAccountDagboard(bad)).toBeUndefined();
    }
  });

  it("read the account's part of an answer, with the dagboard it opened", () => {
    expect(readAccountAnswer({ operation: 'save_dagboard', account: true })).toEqual({ account: true });
    expect(readAccountAnswer({ account: true, opened: DAGBOARD })).toEqual({ account: true, opened: DAGBOARD });
    expect(readAccountAnswer({ account: true, opened: { resource_id: 'x' } })).toEqual({ account: true });
    expect(readAccountAnswer({ operation: 'save_dagboard' })).toBeUndefined();
    expect(readAccountAnswer(undefined)).toBeUndefined();
  });
});
