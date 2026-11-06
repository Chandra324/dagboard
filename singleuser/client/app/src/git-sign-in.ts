// The one-click sign-ins to the git hosts this build offers, as vite/git-sign-in.ts names
// them: GitHub's through its GitHub App, whose code the account service's exchange trades, with the
// app's installation page, where the user picks the repos it reaches, and GitLab's with PKCE at its
// own token endpoint, asking read_api to read a private source and api to sync or push. Both send
// the user back to the app's git-sign-in.html. The window keeps the sign-in (backend-worker's
// host-tokens.ts) and hands the monoserver its token as it does a pasted one.
import type { WorkerBackendOptions } from '@microquant/backend-worker';
import {
  GIT_SIGN_IN_PAGE, GITHUB_AUTHORIZE, githubInstallUrl, GITLAB_AUTHORIZE, GITLAB_SCOPES, GITLAB_TOKEN,
} from '@microquant/contracts/git-sign-in';

/** What the build names: vite/git-sign-in.ts's settings, or null for none. */
type GitSignInBuild = typeof __GIT_SIGN_IN__;

/** The hosts' sign-ins and the app's sign-in page for them, under `base`: none where the build offers none. */
export function gitSignIns(base: string, build: GitSignInBuild = __GIT_SIGN_IN__): WorkerBackendOptions['gitSignIns'] {
  if (build === null) {
    return undefined;
  }
  const redirect = new URL(GIT_SIGN_IN_PAGE, base).href;
  const { github, gitlab } = build;
  return {
    redirect,
    hosts: {
      ...(github && {
        // A GitHub App's permissions are its own, so it asks for no scope
        'github.com': { clientId: github.clientId, authorize: GITHUB_AUTHORIZE, token: new URL(github.exchange, base).href, scope: '', install: githubInstallUrl(github.app) },
      }),
      ...(gitlab && {
        'gitlab.com': {
          clientId: gitlab.clientId, authorize: GITLAB_AUTHORIZE, token: GITLAB_TOKEN, scope: GITLAB_SCOPES.write, scopes: GITLAB_SCOPES,
          refreshFields: { redirect_uri: redirect },
        },
      }),
    },
  };
}
