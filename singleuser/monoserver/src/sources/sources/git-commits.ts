// The sources (sources.ts): a git library's versions on its host, the review and trust of another
// commit of it, the user's own commits of its bricks, and their publishing to a repo of the user's.

import { gitReference, gitReferenceText } from '@microquant/contracts/dgb';
import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  isCommit, parseVersionTag, publishedNamespace, type CommitGitBrickRequest, type CommitGitBrickResponse, type GitVersionReview, type GitVersions,
  type PinnedCommit, type PinnedCommitRequest, type PublishGitBranchRequest, type PublishGitBranchResponse, type ReviewGitVersionRequest,
  type TrustGitVersionRequest,
} from '@microquant/contracts/sources';
import type { SourceDriver } from '../driver.ts';
import { localCommits, pinnedKey, readPinOf, readTrustedPin, savePin, type Pin } from '../pinned.ts';
import { noGitSources, notPinnedBrick } from '../refusals.ts';
import type { SourcesContext } from './context.ts';

/** The methods of the git sources' driver that a git library's requests need. */
type GitMethod = 'versions' | 'reviewVersion' | 'commitPinned' | 'publishPinned';

/** The git libraries' versions, commits and publishing, for Sources. */
export class GitCommits {
  private readonly ctx: SourcesContext;

  constructor(ctx: SourcesContext) {
    this.ctx = ctx;
  }

  async commitGitBrick({ brick, code, dagboard, message }: CommitGitBrickRequest): Promise<CommitGitBrickResponse> {
    const { repo, path, pin } = await this.trustedPinOfBrick(brick);
    const made = await this.gitDriver('commitPinned').commitPinned(pin, { path, code, dagboard, ...(message !== undefined && { message }) }, this.ctx.browser.store);
    const now = this.ctx.now().toISOString();
    await savePin(this.ctx.browser.store, { repo, commit: made.commit, local: true, kept: now, trusted: now });
    return { brick: gitReferenceText({ repo, commit: made.commit, path }), ...made };
  }

  async gitVersions(repo: string): Promise<GitVersions> {
    const local = await localCommits(this.ctx.browser.store, repo.toLowerCase());
    const versions = await this.gitDriver('versions').versions(repo, local, this.ctx.browser.store);
    return { ...versions, local };
  }

  async reviewGitVersion({ repo, from, to, bricks }: ReviewGitVersionRequest): Promise<GitVersionReview> {
    checkCommit(from);
    checkCommit(to);
    const [was, next] = [await readPinOf(this.ctx.browser.store, repo.toLowerCase(), from), await readPinOf(this.ctx.browser.store, repo.toLowerCase(), to)];
    if (next?.local === true) {
      throw new RpcError(Code.FAILED_PRECONDITION, `Commit ${to.slice(0, 7)} of ${repo} is one only this workspace has, which the host can't compare`);
    }
    return this.gitDriver('reviewVersion').reviewVersion(repo, from, to, bricks, this.ctx.browser.store, was?.local === true);
  }

  async trustGitVersion({ repo, commit, tag }: TrustGitVersionRequest): Promise<void> {
    const namespace = repo.toLowerCase();
    checkCommit(commit);
    if (tag !== undefined && parseVersionTag(tag) === undefined) {
      throw new RpcError(Code.INVALID_ARGUMENT, `${JSON.stringify(tag)} isn't a version tag, vX.Y.Z or <library>/vX.Y.Z`);
    }
    const now = this.ctx.now().toISOString();
    const kept = await readPinOf(this.ctx.browser.store, namespace, commit);
    const pin: Pin = kept === undefined ? { repo: namespace, commit, ...(tag !== undefined && { tag }), kept: now } : { ...kept, ...(kept.tag === undefined && tag !== undefined && { tag }) };
    await savePin(this.ctx.browser.store, { ...pin, trusted: kept?.trusted ?? now }, pinnedKey(namespace, commit));
  }

  async pinnedCommit({ repo, commit }: PinnedCommitRequest): Promise<PinnedCommit | null> {
    const pin = await readPinOf(this.ctx.browser.store, repo.toLowerCase(), commit);
    return pin === undefined
      ? null
      : { repo: pin.repo, commit: pin.commit, ...(pin.tag !== undefined && { tag: pin.tag }), ...(pin.local === true && { local: true }) };
  }

  async publishGitBranch({ brick, to, dryRun }: PublishGitBranchRequest, token?: string): Promise<PublishGitBranchResponse> {
    const { path, pin } = await this.trustedPinOfBrick(brick);
    const published = await this.gitDriver('publishPinned').publishPinned(pin, { to, ...(dryRun !== true && token !== undefined && { token }) }, this.ctx.browser.store);
    const answer = { branch: published.branch ?? '', base: published.base, commits: published.messages };
    if (published.pushed === undefined) {
      return answer;
    }
    const repo = publishedNamespace(to);
    const now = this.ctx.now().toISOString();
    await savePin(this.ctx.browser.store, { repo, commit: published.pushed, kept: now, trusted: now });
    return { ...answer, brick: gitReferenceText({ repo, commit: published.pushed, path }), commit: published.pushed };
  }

  // The git sources' driver, with `method`, or UNAVAILABLE where the app has none
  private gitDriver<K extends GitMethod>(method: K): SourceDriver & Required<Pick<SourceDriver, K>> {
    const driver = this.ctx.drivers.get('git');
    if (driver?.[method] === undefined) {
      throw noGitSources();
    }
    return driver as SourceDriver & Required<Pick<SourceDriver, K>>;
  }

  // The repo, commit and path of a git library's brick, `<repo>@<commit>/<module.path>`, with the
  // pin of its commit, the repo's namespace in lower case. Throws INVALID_ARGUMENT for an id that
  // isn't a pinned brick's, NOT_FOUND for a commit the workspace doesn't keep, and
  // FAILED_PRECONDITION, with UNTRUSTED_SOURCE, for one whose code the user hasn't trusted
  private async trustedPinOfBrick(brick: string): Promise<{ repo: string; path: string; pin: Pin }> {
    const git = gitReference(brick);
    if (git === undefined) {
      throw notPinnedBrick(brick);
    }
    const repo = git.repo.toLowerCase();
    const pin = await readTrustedPin(this.ctx.browser.store, repo, git.commit);
    if (pin === undefined) {
      throw new RpcError(Code.NOT_FOUND, `The workspace doesn't keep ${repo} at ${git.commit}`);
    }
    return { repo, path: git.path, pin };
  }
}

// Throws INVALID_ARGUMENT for a commit that isn't a full sha
function checkCommit(commit: string): void {
  if (!isCommit(commit)) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${JSON.stringify(commit)} isn't a commit's full sha`);
  }
}
