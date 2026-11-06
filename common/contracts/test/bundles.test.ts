// The links that open a dagboard from where it lives (src/bundles.ts): the repo a
// remote's URL names on GitHub or GitLab, the link to a repo, a folder or a drive item,
// written and read back, with the drive's id in the storage's names, and a repo's URL as a
// conversion takes it, with a folder's, and the names a dagboard can have, whose files fit in 255 bytes.

import { describe, expect, it } from 'vitest';
import { dagboardNameMessage, dagboardNameProblem, hostedRepo, withoutCredentials, isRef, LINK_DRIVES, linkProvider, openLink, readOpenLink, repoUrlOf, titleFileName, type OpenSource, type OpenTarget } from '../src/bundles.ts';
import { RESULTS_EXTENSION } from '../src/repo-layout.ts';
import { DRIVE_PROVIDERS } from '../src/storage.ts';

describe('hostedRepo', () => {
  it.each([
    ['https://github.com/ada/dagboards', 'github.com', 'ada/dagboards'],
    ['https://github.com/ada/dagboards.git', 'github.com', 'ada/dagboards'],
    ['https://github.com/ada/dagboards/', 'github.com', 'ada/dagboards'],
    ['  https://www.github.com/ada/dagboards  ', 'github.com', 'ada/dagboards'],
    ['git@github.com:ada/dagboards.git', 'github.com', 'ada/dagboards'],
    ['ssh://git@github.com/ada/dagboards.git', 'github.com', 'ada/dagboards'],
    ['HTTPS://GitHub.com/Ada/Dagboards', 'github.com', 'Ada/Dagboards'],
    ['https://github.com/ada/.github', 'github.com', 'ada/.github'],
    ['https://github.com/ada/my_repo-2.0', 'github.com', 'ada/my_repo-2.0'],
    ['https://gitlab.com/ada/dagboards', 'gitlab.com', 'ada/dagboards'],
    ['https://gitlab.com/team/finance/dagboards.git', 'gitlab.com', 'team/finance/dagboards'],
    ['git@gitlab.com:team/finance/dagboards.git', 'gitlab.com', 'team/finance/dagboards'],
    // With a user name, a token or a port, as git takes them
    ['https://ana@github.com/ana/dagboards.git', 'github.com', 'ana/dagboards'],
    ['https://ana:ghp_x1@github.com/ana/dagboards.git', 'github.com', 'ana/dagboards'],
    ['https://ghp_x1@github.com/ana/dagboards', 'github.com', 'ana/dagboards'],
    ['https://oauth2:glpat-x1@gitlab.com/g/p.git', 'gitlab.com', 'g/p'],
    ['https://ana:p@ss@gitlab.com/team/finance/dagboards', 'gitlab.com', 'team/finance/dagboards'],
    ['ssh://git@github.com:22/ana/d.git', 'github.com', 'ana/d'],
  ])('reads %s', (remote, host, path) => {
    expect(hostedRepo(remote)).toEqual({ host, path });
  });

  it.each([
    '',
    'github.com/ada/dagboards',
    'http://github.com/ada/dagboards',
    'https://github.com/ada',
    'https://github.com/ada/dagboards/tree/main',
    'https://gitlab.com/ada/dagboards/-/tree/main',
    'https://bitbucket.org/ada/dagboards',
    'https://github.example.com/ada/dagboards',
    'git@github.com/ada/dagboards.git',
    'https://github.com:ada/dagboards',
    'https://github.com/ada/..',
    'https://github.com/-ada/dagboards',
    'https://github.com/ada//dagboards',
    'https://github.com/ada/dag boards',
    'https://github.com/ada/dagboards?tab=readme',
    'https://github.com@evil.example/ada/dagboards',
    'https://evil.example/@github.com/ada/dagboards',
    'https://ana@evil.example/ada/dagboards',
    'ssh://git@github.com:x/ada/dagboards',
  ])("doesn't read %j", (remote) => {
    expect(hostedRepo(remote)).toBeUndefined();
  });
});

describe('withoutCredentials', () => {
  it.each([
    ['https://ana:ghp_x1@github.com/ana/dagboards.git', 'https://github.com/ana/dagboards.git'],
    ['https://ghp_x1@github.com/ana/dagboards', 'https://github.com/ana/dagboards'],
    ['  https://oauth2:glpat-x1@gitlab.com/g/p.git ', 'https://gitlab.com/g/p.git'],
    ['https://ana:p@ss@git.example.com/ana/d.git', 'https://git.example.com/ana/d.git'],
    ['http://ana:secret@git.example.com/d.git', 'http://git.example.com/d.git'],
    ['ssh://git:secret@github.com:22/ana/d.git', 'ssh://git@github.com:22/ana/d.git'],
    ['ssh://git@github.com/ana/d.git', 'ssh://git@github.com/ana/d.git'],
    ['git@github.com:ana/d.git', 'git@github.com:ana/d.git'],
    ['https://github.com/ana/d.git', 'https://github.com/ana/d.git'],
    ['https://git.example.com/ana/d@v1', 'https://git.example.com/ana/d@v1'],
    ['/srv/git/d.git', '/srv/git/d.git'],
  ])('shows %s as %s', (remote, shown) => {
    expect(withoutCredentials(remote)).toBe(shown);
  });
});

describe('openLink', () => {
  const repo = { host: 'github.com', path: 'ada/dagboards' } as const;
  const git = (ref?: string): OpenSource => ({ kind: 'git', repo, ...(ref !== undefined && { ref }) });

  it('opens a repo from its default branch', () => {
    expect(openLink({ source: git() })).toBe('https://dagboard.ai/open?src=git:github.com/ada/dagboards');
  });

  it('opens one of its dagboards, by its title', () => {
    expect(openLink({ source: git(), dagboard: 'Prices' })).toBe('https://dagboard.ai/open?src=git:github.com/ada/dagboards&dagboard=Prices');
  });

  it('opens it at a commit, branch or tag', () => {
    expect(openLink({ source: git('3f2a9c1') })).toBe('https://dagboard.ai/open?src=git:github.com/ada/dagboards@3f2a9c1');
    expect(openLink({ source: git('release/1'), dagboard: 'Prices' }))
      .toBe('https://dagboard.ai/open?src=git:github.com/ada/dagboards@release%2F1&dagboard=Prices');
  });

  it('opens a GitLab repo in its groups', () => {
    expect(openLink({ source: { kind: 'git', repo: { host: 'gitlab.com', path: 'team/finance/dagboards' } } }))
      .toBe('https://dagboard.ai/open?src=git:gitlab.com/team/finance/dagboards');
  });

  it('opens a folder, by the name the sharer gave, and a drive item', () => {
    expect(openLink({ source: { kind: 'folder', folder: 'Team (shared)/dagboards' }, dagboard: 'Prices' }))
      .toBe('https://dagboard.ai/open?src=folder:Team%20%28shared%29%2Fdagboards&dagboard=Prices');
    expect(openLink({ source: { kind: 'drive', provider: 'gdrive', item: '1AbC-d_E' } })).toBe('https://dagboard.ai/open?src=drive:gdrive/1AbC-d_E');
  });

  it('percent-encodes the title, parentheses and all, so the link stays whole in Markdown', () => {
    const link = openLink({ source: { kind: 'git', repo: { host: 'gitlab.com', path: 'team/finance/dagboards' } }, dagboard: "Sales (EU) & Ops: Q1's * é/100%" });
    expect(link).toBe('https://dagboard.ai/open?src=git:gitlab.com/team/finance/dagboards&dagboard=Sales%20%28EU%29%20%26%20Ops%3A%20Q1%27s%20%2A%20%C3%A9%2F100%25');
    expect(link).not.toMatch(/[()]/);
    expect(new URL(link).searchParams.get('dagboard')).toBe("Sales (EU) & Ops: Q1's * é/100%");
  });
});

describe('readOpenLink', () => {
  const targets: [string, OpenTarget][] = [
    ['a repo', { source: { kind: 'git', repo: { host: 'github.com', path: 'ada/dagboards' } } }],
    ['a repo at a branch', { source: { kind: 'git', repo: { host: 'github.com', path: 'ada/dagboards' }, ref: 'feature/q1@eu' }, dagboard: 'Prices' }],
    ['a GitLab repo at a commit', {
      source: { kind: 'git', repo: { host: 'gitlab.com', path: 'team/finance/dagboards' }, ref: '3f2a9c1d0e8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f' }, dagboard: 'Q1',
    }],
    ['a folder', { source: { kind: 'folder', folder: 'C:\\Users\\Ada\\Dropbox\\Dagboards (team)' }, dagboard: "Sales (EU) & Ops: é/100% + more" }],
    ['a drive item', { source: { kind: 'drive', provider: 'onedrive', item: '01BYE5RZ!6Y2GOVW7725BZO354PWSELRRZ' } }],
  ];

  it.each(targets)('reads back a link to %s', (_, target) => {
    expect(readOpenLink(openLink(target))).toEqual(target);
  });

  it("reads dagboard.ai's link, and its query alone, and no other host's", () => {
    const query = '?src=git:github.com/ada/dagboards@main&dagboard=Prices';
    const target = { source: { kind: 'git', repo: { host: 'github.com', path: 'ada/dagboards' }, ref: 'main' }, dagboard: 'Prices' };
    expect(readOpenLink(new URL(`https://dagboard.ai/open${query}`))).toEqual(target);
    expect(readOpenLink(`https://dagboard.ai/open/${query}`)).toEqual(target);
    expect(readOpenLink(query)).toEqual(target);
    expect(readOpenLink(new URLSearchParams(query))).toEqual(target);
    for (const other of ['https://www.dagboard.ai/open', 'http://dagboard.ai/open', 'http://localhost:5173/open', 'https://example.com/app/open', 'https://dagboard.ai/app/open']) {
      expect(readOpenLink(`${other}${query}`)).toBeUndefined();
    }
  });

  it('reads the earlier links, which name the repo and its ref apart', () => {
    expect(readOpenLink('https://dagboard.ai/open?repo=github.com/ada/dagboards')).toEqual({
      source: { kind: 'git', repo: { host: 'github.com', path: 'ada/dagboards' } },
    });
    expect(readOpenLink('https://dagboard.ai/open?repo=gitlab.com/team/finance/dagboards&ref=release%2F1&dagboard=Prices')).toEqual({
      source: { kind: 'git', repo: { host: 'gitlab.com', path: 'team/finance/dagboards' }, ref: 'release/1' }, dagboard: 'Prices',
    });
  });

  it.each([
    '',
    'https://dagboard.ai/',
    'https://dagboard.ai/open',
    'https://dagboard.ai/dashboards?src=git:github.com/ada/dagboards',
    'https://dagboard.ai/open?src=github.com/ada/dagboards',
    'https://dagboard.ai/open?src=git:bitbucket.org/ada/dagboards',
    'https://dagboard.ai/open?src=git:github.com/ada',
    'https://dagboard.ai/open?src=git:github.com/ada/dagboards/tree/main',
    'https://dagboard.ai/open?src=git:github.com/ada/dagboards@',
    'https://dagboard.ai/open?src=git:github.com/ada/dagboards@a..b',
    'https://dagboard.ai/open?src=git:github.com/ada/dagboards@main%20branch',
    'https://dagboard.ai/open?src=git:github.com/ada/dagboards&dagboard=',
    'https://dagboard.ai/open?src=folder:',
    'https://dagboard.ai/open?src=drive:gdrive',
    'https://dagboard.ai/open?src=drive:gdrive/',
    'https://dagboard.ai/open?src=drive:box/1AbC',
    'https://dagboard.ai/open?src=url:https://example.com/dagboards.zip',
    'https://dagboard.ai/open?repo=bitbucket.org/ada/dagboards',
    'not a link',
  ])("doesn't read %j", (link) => {
    expect(readOpenLink(link)).toBeUndefined();
  });
});

describe("a link's drive", () => {
  it('is the drive the storage names, and back, for each drive', () => {
    expect(LINK_DRIVES).toEqual({ gdrive: 'google-drive', onedrive: 'onedrive', dropbox: 'dropbox' });
    expect(DRIVE_PROVIDERS.map(linkProvider)).toEqual(['gdrive', 'onedrive', 'dropbox']);
    for (const drive of DRIVE_PROVIDERS) {
      expect(LINK_DRIVES[linkProvider(drive)]).toBe(drive);
    }
  });
});

describe('isRef', () => {
  it.each(['main', 'release/1', 'v1.2.0', 'feature/q1@eu', '3f2a9c1', 'HEAD'])('takes %j', (ref) => {
    expect(isRef(ref)).toBe(true);
  });

  it.each(['', '@', 'a..b', 'main branch', 'a~1', 'a^', 'a:b', 'a?', 'a*', 'a[b', 'a\\b', '@{-1}', 'a//b', 'a/.b', '.a', '-a', '/a', 'a/', 'a.', 'a.lock', 'a\nb'])(
    "refuses %j", (ref) => {
      expect(isRef(ref)).toBe(false);
    },
  );
});

describe('repoUrlOf', () => {
  it("names a repo on GitHub or GitLab, as a remote does", () => {
    for (const url of ['https://github.com/ada/sales', ' https://www.github.com/ada/sales.git/ ', 'git@github.com:ada/sales.git', 'https://github.com/ada/sales?tab=readme#top']) {
      expect(repoUrlOf(url)).toEqual({ repo: { host: 'github.com', path: 'ada/sales' } });
    }
    expect(repoUrlOf('https://gitlab.com/team/finance/sales')).toEqual({ repo: { host: 'gitlab.com', path: 'team/finance/sales' } });
  });

  it("or a page of a GitHub repo's tree, at a ref that may hold `/`, and a folder, whose parts it decodes", () => {
    expect(repoUrlOf('https://github.com/ada/sales/tree/main')).toEqual({ repo: { host: 'github.com', path: 'ada/sales' }, tree: 'main' });
    expect(repoUrlOf('https://github.com/ada/sales/tree/release/2/apps/sales%20report/')).toEqual({
      repo: { host: 'github.com', path: 'ada/sales' }, tree: 'release/2/apps/sales report',
    });
  });

  it("isn't another host's, another page of a repo, or a tree's with an empty or relative part", () => {
    for (const url of [
      '', 'https://example.com/ada/sales', 'https://github.com/ada', 'https://github.com/ada/sales/blob/main/run.py', 'https://github.com/ada/sales/tree/',
      'https://github.com/ada/sales/tree/main//apps', 'https://github.com/ada/sales/tree/main/../apps', 'https://github.com/ada/sales/tree/%E0%A4%A',
      'http://github.com/ada/sales',
    ]) {
      expect(repoUrlOf(url), url).toBeUndefined();
    }
  });
});

describe('the names a dagboard can have', () => {
  it.each(["Regression with R's glm", 'Café', 'Ελλάδα', '東京 2', 'Prices (daily), v2.1', 'snake_case', 'Console', 'COM10'])('takes the dagboard name %j', (name) => {
    expect(dagboardNameProblem(name)).toBeUndefined();
    expect(dagboardNameMessage(name)).toBeUndefined();
  });

  it.each([
    [' Padded', 'spaces'], ['Padded\t', 'spaces'], ['', 'short'], ['x', 'short'], ['_new', 'underscore'], ['Sales/Q1', 'character'], ['a:b', 'character'],
    ['what?', 'character'], ['Tab\there', 'character'], ['Half \uD83D', 'character'], ['.hidden', 'period'], ['Prices.', 'period'], ['nul', 'device'], ['aux.txt', 'device'],
  ])('refuses the dagboard name %j: %s', (name, problem) => {
    expect(dagboardNameProblem(name)).toBe(problem);
  });

  it('tells the AI why a name is refused', () => {
    expect(dagboardNameMessage('_new')).toBe('"_new" can\'t name a dagboard: names don\'t start with an underscore');
    expect(dagboardNameMessage('Sales/Q1')).toBe('"Sales/Q1" can\'t name a dagboard: names can\'t contain any of / \\ : * ? " < > | or control characters');
  });

  // Each CJK character is 9 bytes in a file name and each Cyrillic letter 6, and `.results.json` takes 13 of the 255
  it.each([
    ['26 Japanese characters', '売'.repeat(26), undefined],
    ['27 Japanese characters', '売'.repeat(27), 'long'],
    ['40 Cyrillic letters', 'Я'.repeat(40), undefined],
    ['41 Cyrillic letters', 'Я'.repeat(41), 'long'],
    ['242 ASCII letters', 'a'.repeat(242), undefined],
    ['243 ASCII letters', 'a'.repeat(243), 'long'],
    ["a 25-character Japanese title", '2024年第3四半期の地域別売上ダッシュボード分析', undefined],
    ["a 48-letter Russian title", 'Анализ продаж по регионам за третий квартал года', 'long'],
  ])("checks the length of %s's files' names", (_, name, problem) => {
    const bytes = new TextEncoder().encode(`${titleFileName(name)}${RESULTS_EXTENSION}`).length;
    expect(bytes > 255).toBe(problem === 'long');
    expect(dagboardNameProblem(name)).toBe(problem);
  });

  it("tells the AI a name is too long, and keeps repo-layout's results file end", () => {
    expect(dagboardNameMessage('Я'.repeat(41))).toMatch(/can't name a dagboard: the name is too long: .* 255 bytes/);
    expect(RESULTS_EXTENSION).toBe('.results.json');
  });
});
