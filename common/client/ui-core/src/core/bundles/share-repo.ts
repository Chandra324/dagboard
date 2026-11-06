// Sharing the workspace as a git repo: the repo's URL as the user gives it, which the
// README's link and each dagboard's need to be a repo's on GitHub or GitLab, the git commands that
// commit the workspace's files and push them there, and what the app's own push needs and says:
// the token the user makes on the host, and how the push went.
import type { GitHost, RepoHost } from '@microquant/api-core';
import {
  hostedRepo,
  openLink,
  type HostedRepo,
  type RepoPush,
} from '@microquant/contracts/bundles';
import { t } from '@microquant/model/core/i18n/locale';

/** The repo the URL names on GitHub or GitLab, or undefined for any other URL. */
export const repoOf = (remote: string): HostedRepo | undefined =>
  hostedRepo(remote);

/**
 * The link that opens a dagboard in the app from the repo's default branch, by its title,
 * for anyone who can read the repo.
 */
export const dagboardLink = (repo: HostedRepo, title: string): string =>
  openLink({ source: { kind: 'git', repo }, dagboard: title });

/** Why the URL can't be the repo's, or undefined when it can. */
export function remoteError(remote: string): string | undefined {
  return hostedRepo(remote)
    ? undefined
    : t(
        "That's not a GitHub or GitLab repo URL. Paste one such as {github} or {gitlab}.",
        {
          github: 'https://github.com/you/dagboards',
          gitlab: 'git@gitlab.com:you/dagboards.git',
        }
      );
}

/** What the commands name the repo by until the user gives its URL. */
export const REMOTE_PLACEHOLDER = '<the repo URL>';

/**
 * The commands that make the folder a git repo, commit its files and push them to the repo at
 * `remote`, on a branch named main. A clone of the repo needs only the last three.
 */
export function gitCommands(remote?: string): string {
  return [
    'git init -b main',
    'git add .',
    'git commit -m "Share my dagboards"',
    `git remote add origin ${remote?.trim() || REMOTE_PLACEHOLDER}`,
    'git push -u origin main',
  ].join('\n');
}

/** The message the app's push commits with, until the user writes another. */
export const PUSH_MESSAGE = 'Share my dagboards';

/** Each host's name, the token a push needs there, where the user makes one, and how. */
export const HOST_TOKENS: Record<
  GitHost,
  /** `reads`: what a token that only reads a private repo needs. */
  {
    label: string;
    needs: string;
    reads: string;
    create: string;
    steps: (reads: boolean) => string[];
  }
> = {
  'github.com': {
    label: 'GitHub',
    get needs() {
      return t(
        'A fine-grained token with this repo under Repository access, and Contents set to Read and write under Repository permissions, and nothing else.'
      );
    },
    get reads() {
      return t(
        'A fine-grained token with this repo under Repository access, and Contents set to Read-only under Repository permissions, and nothing else.'
      );
    },
    create: 'https://github.com/settings/personal-access-tokens/new',
    // The settings of GitHub's form, in its order, that each break a push left at their defaults
    steps: (reads) => [
      t(
        'Resource owner: the account or organization that owns the repo. An organization may have to approve the token before it works.'
      ),
      t(
        "Repository access: Only select repositories, with this repo selected. A repo you make later isn't in the token until you add it."
      ),
      reads
        ? t(
            'Repository permissions: Contents set to Read-only. GitHub adds Metadata, read-only, itself.'
          )
        : t(
            "Repository permissions: Contents set to Read and write, since Read-only can't push. GitHub adds Metadata, read-only, itself."
          ),
      t(
        'Expiration: once the token expires, make a new one and paste it here.'
      ),
    ],
  },
  'gitlab.com': {
    label: 'GitLab',
    get needs() {
      return t(
        'A token with the api scope that can push to this project: a project access token with the Developer role, or a personal one.'
      );
    },
    get reads() {
      return t(
        'A token with the read_api scope that can read this project: a project access token with the Reporter role, or a personal one.'
      );
    },
    create: 'https://gitlab.com/-/user_settings/personal_access_tokens',
    steps: (reads) => [
      t(
        "A project access token, in the project's Settings under Access tokens, or a personal access token, which has your own role in the project."
      ),
      reads
        ? t('Role: Reporter or higher.')
        : t("Role: Developer or higher, since Reporter can't push."),
      reads
        ? t(
            "Scopes: read_api, since the app reads the project through GitLab's API."
          )
        : t("Scopes: api, since the app commits through GitLab's API."),
      t(
        'Expiration date: once the token expires, make a new one and paste it here.'
      ),
    ],
  },
};

/** What the token field says of a host's token: GitHub's or GitLab's, or a git server's by its URL. */
interface HostTokenInfo {
  label: string;
  needs: string;
  reads: string;
  /** Where the user makes one, where the app knows. */
  create?: string;
  /** How to make one, setting by setting, for a token that writes or one that `reads` only. */
  steps?: (reads: boolean) => string[];
}

/** The docs' page, and its section, on making a token for GitHub or GitLab. */
export const TOKEN_DOCS = { page: 'sources', section: 'git-host-tokens' };

/**
 * A host's name, the token it needs and where the user makes one: GitHub's and GitLab's, or for a
 * git server by its URL, its host as the URL names it, and a token or password for git's
 * basic auth, which the server may not ask for.
 */
export function hostTokenInfo(host: RepoHost): HostTokenInfo {
  if (host === 'github.com' || host === 'gitlab.com') return HOST_TOKENS[host];
  return {
    label: new URL(host).host,
    get needs() {
      return t(
        'An access token that can push to this repo, or user:password. Leave it empty for a server that asks for none.'
      );
    },
    get reads() {
      return t(
        'An access token that can read this repo, or user:password. Leave it empty for a server that asks for none.'
      );
    },
  };
}

/** The page of a commit of the repo on its host. */
export const commitLink = (repo: HostedRepo, commit: string): string =>
  repo.host === 'github.com'
    ? `https://github.com/${repo.path}/commit/${commit}`
    : `https://gitlab.com/${repo.path}/-/commit/${commit}`;

/** What a push of the workspace did, or why it pushed nothing. */
export function pushSummary(push: RepoPush): string {
  switch (push.kind) {
    case 'pushed':
      return t(
        'Pushed {count, plural, one {# file} other {# files}} to {branch}.',
        { count: push.changed, branch: push.branch }
      );
    case 'unchanged':
      return t(
        'Nothing to push: {branch} already has the workspace as it is.',
        { branch: push.branch }
      );
    case 'moved':
      if (push.last === undefined) {
        return t(
          "Nothing was pushed: {branch} has a workspace this one didn't push.",
          { branch: push.branch }
        );
      }
      return push.commits.length === 0
        ? t('Nothing was pushed: {branch} moved since your last push.', {
            branch: push.branch,
          })
        : t(
            'Nothing was pushed: {branch} moved since your last push, with {count, plural, one {this commit} other {these # commits}}:',
            { branch: push.branch, count: push.commits.length }
          );
  }
}
