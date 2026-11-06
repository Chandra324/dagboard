// A repo on GitHub or GitLab: the remote URLs that name one, without their credentials, and a
// repo's URL with a folder of its tree.

/** A repo on one of the git hosts the app reads: its host, and its path there, `<owner>/<name>`, which GitLab's groups may lengthen. */
export interface HostedRepo {
  host: 'github.com' | 'gitlab.com';
  path: string;
}

/** The domain of the google.rpc.ErrorInfo that the refusals of a read of a HostedRepo carry. */
export const GIT_HOSTS_ERROR_DOMAIN = 'singleuser.git-hosts';
/**
 * FAILED_PRECONDITION: the repo has no commit yet, so it has no branch, tag or commit to read. Its
 * metadata has `repo`, as `<host>/<path>`.
 */
export const EMPTY_REPO = 'EMPTY_REPO';

// The forms of a remote's URL, as git takes them and the hosts show them: the host, and the path.
// An `https://` URL may carry a user name and a token or password before the host, such
// as GitLab's `oauth2:<token>@`, and an `ssh://` one a port after it.
const REMOTE_FORMS = [
  /^https:\/\/(?:[^/?#\s]+@)?(?:www\.)?(github\.com|gitlab\.com)\/(.+)$/i,
  /^ssh:\/\/git@(github\.com|gitlab\.com)(?::[0-9]+)?\/(.+)$/i,
  /^git@(github\.com|gitlab\.com):(.+)$/i,
];

// A part of a repo's path: an owner, a group or a name, which neither host lets start with `-`
const PATH_PART = /^[A-Za-z0-9_.][A-Za-z0-9_.-]*$/;

/**
 * The repo a remote's URL names on GitHub or GitLab: `https://[<user>[:<token>]@]<host>/<path>`,
 * `git@<host>:<path>` or `ssh://git@<host>[:<port>]/<path>`, with or without `.git` at its end. A GitHub repo's path is
 * `<owner>/<name>`, and a GitLab one's has a part or more for its groups. Undefined for any other
 * URL, such as another host's, or a page in a repo, such as one of its branches.
 */
export function hostedRepo(remote: string): HostedRepo | undefined {
  for (const form of REMOTE_FORMS) {
    const match = form.exec(remote.trim());
    if (match === null) continue;
    const host = match[1]!.toLowerCase() as HostedRepo['host'];
    const path = match[2]!.replace(/\/$/, '').replace(/\.git$/i, '');
    const parts = path.split('/');
    const valid = parts.every((part) => PATH_PART.test(part) && part !== '.' && part !== '..');
    return valid && (host === 'github.com' ? parts.length === 2 : parts.length >= 2) ? { host, path } : undefined;
  }
  return undefined;
}

/**
 * A remote's URL as the app shows or keeps it, without the credentials git lets it carry:
 * all of an `http://` or `https://` URL's userinfo, since a host may take a token as the user name,
 * and the password of any other URL's, such as `ssh://`, whose user name the remote needs. Any
 * other text comes back as it was given.
 */
export function withoutCredentials(remote: string): string {
  const match = /^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)@/i.exec(remote.trim());
  if (match === null) {
    return remote.trim();
  }
  const [whole, scheme, userinfo] = match as unknown as [string, string, string];
  const rest = remote.trim().slice(whole.length);
  if (/^https?:\/\/$/i.test(scheme)) {
    return scheme + rest;
  }
  const user = userinfo.split(':')[0]!;
  return user === '' ? scheme + rest : `${scheme}${user}@${rest}`;
}

/**
 * A repo's URL, as a conversion takes it: the repo, and on GitHub, what follows `/tree/`, a branch,
 * tag or commit and then the folder, if any, such as `main/src/report`. A ref may hold `/`, so the
 * monoserver splits it at the first ref the repo has.
 */
export interface RepoUrl {
  repo: HostedRepo;
  tree?: string;
}

/**
 * The repo that a URL names, on GitHub or GitLab: a repo's own URL, as hostedRepo takes it, or, on
 * GitHub, a page of its tree, `https://github.com/<owner>/<repo>/tree/<ref>[/<folder>]`. Undefined
 * for any other URL, such as another host's, or another page of a repo, such as a file's.
 */
export function repoUrlOf(url: string): RepoUrl | undefined {
  const text = url.trim().replace(/[?#].*$/, '');
  const tree = /^(https:\/\/(?:www\.)?github\.com\/[^/]+\/[^/]+)\/tree\/(.+?)\/?$/i.exec(text);
  const repo = hostedRepo(tree === null ? text : tree[1]!);
  if (repo === undefined) {
    return undefined;
  }
  if (tree === null) {
    return { repo };
  }
  let path: string;
  try {
    path = tree[2]!.split('/').map(decodeURIComponent).join('/');
  } catch {
    return undefined;
  }
  return path.split('/').some((part) => part === '' || part === '.' || part === '..') ? undefined : { repo, tree: path };
}
