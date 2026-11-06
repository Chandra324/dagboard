// What the build tells the app about the one-click sign-ins to the git hosts, from its
// environment: APP_GITHUB_CLIENT_ID and APP_GITHUB_APP, the GitHub App's client ID and its name on
// GitHub, whose installation page picks the repos it reaches, and APP_GITLAB_CLIENT_ID, the GitLab
// application's ID. All are public. Unset, as in `vite dev`, the tests, CI and the browser tests,
// the app offers no one-click sign-in, and the user pastes a token for each host.
//
// GitHub's code goes to the account service's exchange (GITHUB_TOKEN_ROUTE), which holds the app's
// client secret, so GitHub's sign-in needs the build's account service, whose origin the page's
// CSP names (vite/account.ts). GitLab's goes to gitlab.com's own token endpoint, with PKCE, which
// the page's CSP names among the git hosts' (vite/headers.ts). Both send the sign-in's window back to
// the app's GIT_SIGN_IN_PAGE, the drives' sign-in page under a second name, with its headers, which
// a build with a sign-in has.
import { GIT_SIGN_IN_PAGE, GITHUB_TOKEN_ROUTE } from '@microquant/contracts/git-sign-in';
import type { Plugin } from 'vite';
import { accountSettings, type AccountSettings } from './account.ts';
import { signInPage } from './drives.ts';

export { GIT_SIGN_IN_PAGE };

export interface GitSignInSettings {
  /** GitHub's sign-in: the GitHub App's client ID and name, and the URL of the account service's exchange. */
  github?: { clientId: string; app: string; exchange: string };
  /** GitLab's sign-in: the application's ID. */
  gitlab?: { clientId: string };
}

// A GitHub App's client ID, Iv…, and its name on GitHub; a GitLab application's ID
const GITHUB_CLIENT_ID = /^Iv[A-Za-z0-9.]{6,40}$/;
const GITHUB_APP = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const GITLAB_CLIENT_ID = /^[0-9a-f]{64}$/;

/** The sign-ins that `env` names, checked: none when it names neither host. GitHub's needs `account`'s service. */
export function gitSignInSettings(
  env: Readonly<Record<string, string | undefined>> = process.env, account: AccountSettings | undefined = accountSettings(env),
): GitSignInSettings | undefined {
  const github = env.APP_GITHUB_CLIENT_ID?.trim() || undefined;
  const app = env.APP_GITHUB_APP?.trim() || undefined;
  const gitlab = env.APP_GITLAB_CLIENT_ID?.trim() || undefined;
  if (github !== undefined || app !== undefined) {
    if (github === undefined || !GITHUB_CLIENT_ID.test(github)) throw new Error(`APP_GITHUB_CLIENT_ID must be a GitHub App's client ID, Iv…, with APP_GITHUB_APP: ${github ?? ''}`);
    if (app === undefined || !GITHUB_APP.test(app)) throw new Error(`APP_GITHUB_APP must be the GitHub App's name on GitHub, with APP_GITHUB_CLIENT_ID: ${app ?? ''}`);
    if (account === undefined) {
      throw new Error("GitHub's sign-in needs the account service, whose exchange holds the GitHub App's client secret: set APP_FIREBASE_API_KEY and APP_FIREBASE_PROJECT_ID too");
    }
  }
  if (gitlab !== undefined && !GITLAB_CLIENT_ID.test(gitlab)) throw new Error(`APP_GITLAB_CLIENT_ID must be a GitLab application's ID, 64 hex digits: ${gitlab}`);
  if (github === undefined && gitlab === undefined) {
    return undefined;
  }
  return {
    ...(github !== undefined && { github: { clientId: github, app: app!, exchange: `${account!.service}${GITHUB_TOKEN_ROUTE}` } }),
    ...(gitlab !== undefined && { gitlab: { clientId: gitlab } }),
  };
}

/** Serves the git hosts' sign-in page at <base>git-sign-in.html in `vite dev`, and writes it into the build. */
export const gitSignInPage = (): Plugin => signInPage(GIT_SIGN_IN_PAGE, 'git-sign-in-page');
