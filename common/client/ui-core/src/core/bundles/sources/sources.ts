// Sources from outside the app that the user adds, or opens from a link: the repo and ref
// a URL names, as the user pastes it, what the app says of where a source came from, a repo, a
// folder or a folder in a cloud drive, opening a source as the backend read it, untrusted,
// in a sandbox of its own, and the sources the workspace's dagboards came from,
// for Update.
import type {
  BundleOrigin,
  Bundles,
  DagboardSource,
  HostedRepo,
  SourceRead,
  WorkspaceDriveId,
} from '@microquant/api-core';
import {
  hostedRepo,
  isRef,
  originName,
  readOpenLink,
  SOURCE_LIMIT_BYTES,
} from '@microquant/contracts/bundles';
import { t } from '@microquant/model/core/i18n/locale';

import { useUntrustedStore } from '../untrusted/untrusted-store.ts';

/** A repo, at a ref, and the dagboard to show, as a URL names them. */
interface RepoInput {
  repo: HostedRepo;
  ref?: string;
  dagboard?: string;
}

// A page of a repo at a ref: GitHub's /tree/<ref> and /blob/<ref>/, and GitLab's /-/tree/<ref>
const GITHUB_PAGE =
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+\/[^/]+?)\/(?:tree|blob)\/(.+?)\/?$/i;
const GITLAB_PAGE =
  /^(?:https?:\/\/)?(?:www\.)?gitlab\.com\/(.+?)\/-\/(?:tree|blob)\/(.+?)\/?$/i;

/**
 * The repo, and its ref, that what the user pasted names: the repo's URL, as its page, its clone
 * URLs or `<host>/<path>` give it, a page of it at a branch or tag, such as GitHub's `/tree/v1`,
 * or a link that opens it in the app (openLink), which may name a dagboard too. A page's ref is
 * all that follows `/tree/`, so a file's page at a branch with `/` in its name gives no repo.
 * A URL's query and fragment, such as GitLab's `?ref_type=heads` or GitHub's `#readme`, are left
 * out. Undefined for anything else, such as another host's URL.
 */
export function repoInput(text: string): RepoInput | undefined {
  const pasted = text.trim();
  if (/^https?:\/\/[^/]+\/open\?/i.test(pasted)) {
    const target = readOpenLink(pasted);
    return target?.source.kind === 'git'
      ? {
          repo: target.source.repo,
          ...(target.source.ref !== undefined && { ref: target.source.ref }),
          ...(target.dagboard !== undefined && { dagboard: target.dagboard }),
        }
      : undefined;
  }
  const url = withoutQuery(pasted);
  for (const [page, host] of [
    [GITHUB_PAGE, 'github.com'],
    [GITLAB_PAGE, 'gitlab.com'],
  ] as const) {
    const match = page.exec(url);
    if (match === null) continue;
    const repo = hostedRepo(`https://${host}/${match[1]}`);
    const ref = safeDecode(match[2]!);
    return repo && ref !== undefined && isRef(ref) ? { repo, ref } : undefined;
  }
  const repo =
    hostedRepo(url) ??
    (/^(github\.com|gitlab\.com)\//i.test(url)
      ? hostedRepo(`https://${url}`)
      : undefined);
  return repo && { repo };
}

/** A URL without its query and fragment, which name no part of a repo or ref. */
export const withoutQuery = (url: string): string => url.replace(/[?#].*$/, '');

const safeDecode = (part: string): string | undefined => {
  try {
    return decodeURIComponent(part);
  } catch {
    return undefined;
  }
};

/**
 * Each cloud drive's name, and the subscriber's account's, as the app shows it in a
 * sentence: @microquant/contracts/storage's DRIVE_NAMES, written out, since studio doesn't load that entry.
 */
export const DRIVE_NAMES: Readonly<Record<WorkspaceDriveId, string>> = {
  'google-drive': 'Google Drive',
  onedrive: 'OneDrive',
  dropbox: 'Dropbox',
  get dagboard() {
    return t('your dagboard.ai account');
  },
};

/** Where a source came from, as the preview's banner says it: a repo at its ref and commit, a folder, a folder in a cloud drive, or a file. */
export function originText(origin: BundleOrigin): string {
  switch (origin.kind) {
    case 'git':
      return t('the repo {name} at {ref}, commit {commit}', {
        name: originName(origin),
        ref: origin.ref,
        commit: shortCommit(origin.commit),
      });
    case 'folder':
      return t('the folder {name}', { name: origin.name });
    case 'drive':
      return t('the folder {name} in {drive}', {
        name: origin.name,
        drive: DRIVE_NAMES[origin.drive],
      });
    case 'file':
      return origin.name;
  }
}

/** A commit as the app shows it, by its first 7 characters, as git does. */
export const shortCommit = (commit: string): string => commit.slice(0, 7);

/** A source the user added, as the workspace's dagboards came from it: the same repo, ref and commit, folder, drive's folder or file. */
interface SourceGroup {
  origin: BundleOrigin;
  /** Its dagboards, by id, in the order listed. */
  dagboards: string[];
}

/** What tells one source from another. */
export function originKey(origin: BundleOrigin): string {
  switch (origin.kind) {
    case 'git':
      return `git:${origin.repo.host}/${origin.repo.path}@${origin.ref}#${origin.commit}`;
    case 'folder':
      return `folder:${origin.name}`;
    case 'drive':
      return `drive:${origin.drive}/${origin.id}`;
    case 'file':
      return `file:${origin.name}`;
  }
}

/**
 * The sources the user added, each with its dagboards, in the order of their first dagboard. A
 * dagboard from a file the restore modal opened records no origin, so it's in none.
 */
export function sourceGroups(sources: DagboardSource[]): SourceGroup[] {
  const groups = new Map<string, SourceGroup>();
  for (const { dagboard, origin } of sources) {
    if (origin === undefined) continue;
    const key = originKey(origin);
    const group = groups.get(key);
    if (group) {
      group.dagboards.push(dagboard);
    } else {
      groups.set(key, { origin, dagboards: [dagboard] });
    }
  }
  return [...groups.values()];
}

/** What the app reads from a source at most, as it says it. */
export const SOURCE_LIMIT_TEXT = `${Math.round(SOURCE_LIMIT_BYTES / (1024 * 1024))} MB`;

/**
 * Opens a source as the backend read it, untrusted: holds it, with what its preview shows, and
 * answers the dagboard to show in the preview, `dagboard` when it has one by that title, or its
 * first, which runs in the source's sandbox, and which the preview then says it shows in the
 * named one's place, or undefined when it has no dagboard, when
 * the trust dialog opens instead, and no sandbox. Writes nothing to the workspace.
 */
export async function openSource(
  bundles: Bundles,
  read: SourceRead,
  dagboard?: string
): Promise<string | undefined> {
  const [preview, { untrusted }] = await Promise.all([
    bundles.preview(read.bundle),
    bundles.import(read.bundle, 'skip', { untrusted: true }),
  ]);
  const ids = untrusted!.dagboards.map(({ id }) => id);
  const shown = ids.find((id) => id === dagboard) ?? ids[0];
  const missing =
    dagboard !== undefined && !ids.includes(dagboard) ? dagboard : undefined;
  const store = useUntrustedStore.getState();
  store.hold(
    {
      name: originName(read.origin),
      origin: read.origin,
      skipped: read.skipped,
      bytes: read.bundle,
      preview,
      untrusted: untrusted!,
      ...(missing !== undefined && { missing }),
    },
    shown === undefined ? undefined : bundles
  );
  if (shown === undefined) {
    store.openReview();
  }
  return shown;
}
