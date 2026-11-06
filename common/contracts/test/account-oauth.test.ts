import { describe, expect, it } from 'vitest';
import {
  AUTHORIZATION_PARAMS, authorizationParams, CONSENT_QUERY, OAUTH_ROUTES, OAUTH_SCOPE_TEXT, OAUTH_SCOPES, readConsentDecision, readConsentRequest,
} from '../src/account-oauth.ts';

describe("OAuth's consent", () => {
  it('says what each scope lets a client do', () => {
    expect(Object.keys(OAUTH_SCOPE_TEXT).sort()).toEqual([...OAUTH_SCOPES].sort());
  });

  it('serves its routes under /v1/oauth/, which take the Firebase ID token', () => {
    expect(Object.values(OAUTH_ROUTES).every((path) => path.startsWith('/v1/oauth/'))).toBe(true);
  });

  it("passes on the request's parameters, without the marker or any other", () => {
    const query = new URLSearchParams({ [CONSENT_QUERY]: 'authorize', client_id: 'c1', scope: 'dagboards.read', state: 'xyz', extra: 'no' });
    expect(authorizationParams(query)).toEqual({ client_id: 'c1', scope: 'dagboards.read', state: 'xyz' });
    expect(AUTHORIZATION_PARAMS).not.toContain(CONSENT_QUERY);
  });

  it('reads what the client asks for, and refuses another shape', () => {
    const asked = { client: { name: 'Claude', uri: 'https://claude.ai' }, scopes: ['dagboards.read'], redirectHost: 'claude.ai' };
    expect(readConsentRequest(asked)).toEqual(asked);
    for (const bad of [null, {}, { ...asked, scopes: ['admin'] }, { ...asked, client: { name: 'x', uri: 'javascript:alert(1)' } }, { ...asked, redirectHost: 1 }]) {
      expect(readConsentRequest(bad)).toBeUndefined();
    }
  });

  it('sends a browser only to an http or https URL', () => {
    expect(readConsentDecision({ redirect: 'https://claude.ai/api/mcp/auth_callback?code=a' })).toEqual({ redirect: 'https://claude.ai/api/mcp/auth_callback?code=a' });
    expect(readConsentDecision({ redirect: 'http://localhost:3000/cb?code=a' })).toBeDefined();
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'not a url', 3, undefined]) {
      expect(readConsentDecision({ redirect: bad })).toBeUndefined();
    }
  });
});
