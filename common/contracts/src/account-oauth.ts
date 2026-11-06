// OAuth for dagboard.ai's MCP routes: the account service at api.dagboard.ai
// is the authorization server of its MCP routes, as the MCP authorization spec asks (OAuth 2.1
// with PKCE, RFC 9728's protected-resource metadata, RFC 8414's authorization-server metadata and
// RFC 7591's dynamic registration). An AI client, such as Claude, sends the user to the service's
// authorize endpoint, which checks the request and sends the browser on to the app's sign-in page,
// account-sign-in.html, with the request's parameters and `oauth=authorize`. There the user signs
// in with Firebase Auth, sees the client's name and the scopes it asks for, and allows or denies:
// the page reads the request's look and sends the decision on two of the service's routes, with
// the user's Firebase ID token, and goes where the decision says. Both ends read these contracts:
// the account service, and the page in the app.

/** The scopes a client may ask for. */
export const OAUTH_SCOPES = ['dagboards.read', 'dagboards.write', 'bricks.read'] as const;
export type OAuthScope = (typeof OAUTH_SCOPES)[number];

/** What each scope lets the client do, as the consent page lists it. */
export const OAUTH_SCOPE_TEXT: Readonly<Record<OAuthScope, string>> = {
  'dagboards.read': 'See your dagboards',
  'dagboards.write': 'Make, change and delete your dagboards, once you confirm each change',
  'bricks.read': 'See your bricks',
};

/** The consent's routes, each with the user's Firebase ID token. */
export const OAUTH_ROUTES = {
  /** POST AuthorizationParams → ConsentRequest: what the client asks for, once the request checks out. */
  request: '/v1/oauth/request',
  /** POST ConsentDecisionRequest → ConsentDecision: where the browser goes, back to the client. */
  decision: '/v1/oauth/decision',
} as const;

/** The query parameter that marks the sign-in page's consent, and its value. */
export const CONSENT_QUERY = 'oauth';
export const CONSENT_VALUE = 'authorize';

/** The authorization request's parameters, which the consent page passes on as they came. */
export const AUTHORIZATION_PARAMS = ['response_type', 'client_id', 'redirect_uri', 'scope', 'state', 'code_challenge', 'code_challenge_method', 'resource'] as const;
export type AuthorizationParams = Partial<Record<(typeof AUTHORIZATION_PARAMS)[number], string>>;

/** What the client asks for: its name, the scopes and where the browser goes back to. */
export interface ConsentRequest {
  client: { name: string; uri?: string };
  scopes: OAuthScope[];
  /** The host of the client's redirect URI, such as claude.ai. */
  redirectHost: string;
}

export interface ConsentDecisionRequest {
  request: AuthorizationParams;
  allow: boolean;
}

/** Where the browser goes: the client's redirect URI, with the code or the error. */
export interface ConsentDecision {
  redirect: string;
}

/** A refusal of the consent's routes: why, and, when the client should hear of it, where to send the browser. */
export interface ConsentRefusal {
  error: string;
  redirect?: string;
}

/** The authorization request's parameters in `query`, each once, without the marker. */
export function authorizationParams(query: URLSearchParams): AuthorizationParams {
  const params: AuthorizationParams = {};
  for (const name of AUTHORIZATION_PARAMS) {
    const value = query.get(name);
    if (value !== null) params[name] = value;
  }
  return params;
}

const isScope = (value: unknown): value is OAuthScope => (OAUTH_SCOPES as readonly unknown[]).includes(value);

/** Whether `text` is a URL a browser may be sent to: http or https. */
export function isRedirect(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  try {
    const { protocol } = new URL(text);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

/** `value` as a ConsentRequest, or undefined when it isn't one. */
export function readConsentRequest(value: unknown): ConsentRequest | undefined {
  const it = value as Partial<ConsentRequest> | null;
  if (typeof it !== 'object' || it === null || typeof it.client !== 'object' || it.client === null || typeof it.client.name !== 'string') return undefined;
  if (!Array.isArray(it.scopes) || !it.scopes.every(isScope) || typeof it.redirectHost !== 'string') return undefined;
  if (it.client.uri !== undefined && !isRedirect(it.client.uri)) return undefined;
  return { client: { name: it.client.name, ...(it.client.uri !== undefined && { uri: it.client.uri }) }, scopes: [...it.scopes], redirectHost: it.redirectHost };
}

/** `value` as a ConsentDecision, or undefined when it isn't one with an http or https redirect. */
export function readConsentDecision(value: unknown): ConsentDecision | undefined {
  const redirect = (value as Partial<ConsentDecision> | null)?.redirect;
  return isRedirect(redirect) ? { redirect } : undefined;
}
