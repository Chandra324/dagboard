// git for the sharing tests: the git command line on folders on disk, as a user runs it in the
// folder their workspace is kept in, with none of the machine's own git config, and a bare repo
// that stands in for the remote they share, such as GitHub's.

import { execFileSync } from 'node:child_process';

const ENV = {
  ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com',
};

const CONFIG = ['-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', '-c', 'pull.rebase=false', '-c', 'core.autocrlf=false'];

/** Runs git in `cwd`, and answers with what it printed. Throws, with what it printed, when it fails. */
export function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', [...CONFIG, ...args], { cwd, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Runs git in `cwd`, and answers with whether it succeeded, and what it printed. */
export function tryGit(cwd: string, ...args: string[]): { ok: boolean; output: string } {
  try {
    return { ok: true, output: git(cwd, ...args) };
  } catch (err) {
    const { stdout = '', stderr = '' } = err as { stdout?: string; stderr?: string };
    return { ok: false, output: `${stdout}${stderr}` };
  }
}

/** What `git status` lists as changed in the working tree, one `XY path` per line, with nothing for a clean tree. */
export const changes = (cwd: string): string[] => git(cwd, 'status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);

/** Commits everything in the working tree. */
export function commitAll(cwd: string, message: string): void {
  git(cwd, 'add', '--all');
  git(cwd, 'commit', '--quiet', '--message', message);
}
