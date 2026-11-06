// One-click sign-in to the git hosts, beside pasting a token: GitHub's through a GitHub App,
// which the user installs on the repos they choose, and GitLab's through OAuth with PKCE for a
// public client. A GitHub App's code-for-token exchange needs the app's client secret, which no
// page may hold, and GitHub's token endpoint answers no CORS, so the account service makes it, on
// GITHUB_TOKEN_ROUTE, a public route that keeps nothing. GitLab's token endpoint takes a public
// client's PKCE verifier from the browser itself. Both hosts send the sign-in's window back to
// GIT_SIGN_IN_PAGE, the drives' sign-in page under a second name, which answers the window that
// opened it on DRIVE_SIGN_IN_CHANNEL (./storage), with the parameters the host sent it back with.

/** The app's page each git host's sign-in sends the user back to, under the app's base: the redirect URI the apps are registered with. */
export const GIT_SIGN_IN_PAGE = 'git-sign-in.html';

/** GitHub's authorization endpoint, where the user lets a GitHub App act for them. */
export const GITHUB_AUTHORIZE = 'https://github.com/login/oauth/authorize';

/** GitHub's token endpoint, which only the account service calls, with the app's client secret. */
export const GITHUB_TOKEN = 'https://github.com/login/oauth/access_token';

/** The page where the user installs the GitHub App `app`, by its name on GitHub, on the repos they choose, which are all its tokens reach. */
export const githubInstallUrl = (app: string): string => `https://github.com/apps/${encodeURIComponent(app)}/installations/new`;

/**
 * The account service's route that trades a GitHub App's code, or its refresh token, for the
 * user's tokens. It takes a form, as an OAuth token endpoint does: `grant_type`
 * `authorization_code` with `code`, `redirect_uri` and PKCE's `code_verifier`, or `refresh_token`
 * with `refresh_token`, and, optionally, the app's own `client_id`. It answers GitHub's tokens,
 * GitHubTokens, or OAuth's error, `{error, error_description}`.
 */
export const GITHUB_TOKEN_ROUTE = '/v1/git/github/token';

/** What GITHUB_TOKEN_ROUTE answers: GitHub's user tokens, as GitHub's token endpoint names them. */
export interface GitHubTokens {
  access_token: string;
  token_type: string;
  /** Seconds, for an app whose user tokens expire. */
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  scope?: string;
}

/** GitLab's OAuth endpoints, on gitlab.com. */
export const GITLAB_AUTHORIZE = 'https://gitlab.com/oauth/authorize';
export const GITLAB_TOKEN = 'https://gitlab.com/oauth/token';

/** What a token is for: reading a private repo added as a source, or the syncs and pushes, which write. */
export type GitAccess = 'read' | 'write';

/**
 * The scopes the app asks GitLab for: `read_api` to read a private repo, and `api` to sync or push,
 * since both commit through `/api/v4/`.
 */
export const GITLAB_SCOPES: Readonly<Record<GitAccess, string>> = { read: 'read_api', write: 'api' };
