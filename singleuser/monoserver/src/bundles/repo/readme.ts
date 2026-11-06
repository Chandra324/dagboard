// The repo's README and `.gitignore`, which the app writes as text: the README when the folder has
// none, and in `.gitignore` the paths git leaves out that it lacks.

import { linkProvider, openLink, type HostedRepo } from '@microquant/contracts/bundles';
import { ACCOUNT_DRIVE, DRIVE_NAMES, type DriveFolderRef, type StorageDrive } from '@microquant/contracts/storage';

/** What git leaves out: the snapshots of dagboards whose results aren't kept with them, and the sync's conflict copies. */
export const IGNORED = ['.dagboard/snapshots/', 'conflicts/'];

/** What a README describes: the workspace's library, the repo it's pushed to, and the folder in a cloud drive it's kept in. */
export interface ReadmeContents {
  library: string;
  /** The repo on GitHub or GitLab the user pushes the folder to, whose default branch the README's link opens in the app. */
  repo?: HostedRepo;
  /**
   * The folder in a cloud drive the workspace is kept in, whose link opens it in the app for
   * the people it's shared with there, or in the subscriber's account, which no one else opens.
   */
  drive?: DriveFolderRef<StorageDrive>;
}

/**
 * The README the app writes: the library's name, the "Open in dagboard.ai" link that opens
 * the repo's default branch in the app once the repo it's pushed to is known, or, in a folder in a
 * cloud drive, the folder's link and the repo's once it's known, as in a folder on the device
 * for one in the subscriber's account, which no one else opens, a line on what opening it
 * runs, and what the repo holds. It names no dagboard, so two users' new dagboards merge in git
 * without touching it. See the folder's sync for when it's written again.
 */
export function readmeText({ library, repo, drive }: ReadmeContents): string {
  const gitLink = repo && openLink({ source: { kind: 'git', repo } });
  let open: string;
  if (drive !== undefined && drive.drive !== ACCOUNT_DRIVE) {
    const name = DRIVE_NAMES[drive.drive];
    open = `[Open in dagboard.ai](${openLink({ source: { kind: 'drive', provider: linkProvider(drive.drive), item: drive.id } })}) opens this folder's dagboards in the app for the people it's shared with in ${name}, once they sign in to ${name}.`;
    if (gitLink !== undefined) {
      open += ` [This link](${gitLink}) opens them from the default branch of the repo they're pushed to.`;
    }
  } else {
    open = gitLink === undefined
      ? 'A link here opens this repo\'s dagboards in the app once the URL of the repo this folder is pushed to is entered in the app, under Settings, Your data, Share via git.'
      : `[Open in dagboard.ai](${gitLink}) opens this repo's dagboards in the app, from its default branch.`;
  }
  return `# ${library}

Dagboards, and the Logic Bricks they run, from the [dagboard.ai](https://dagboard.ai) app.

${open} Opening them runs this ${drive === undefined ? 'repo' : 'folder'}'s Python code in your browser, once you've reviewed it: the app shows you the code first, and runs none of it until you trust it.

## What's here

- \`pyproject.toml\`: the library, \`${library}\`, by name under \`[tool.bricks]\`.
- \`${library}/\`: the library's own Logic Bricks, each a Python module with a \`handle()\` function.
- [\`dagboards/\`](dagboards/): each dagboard, as a \`.dgb\` file of readable JSON, which names its bricks \`<library>/<module.path>\`, such as \`${library}/double\`.
- \`data/\`: the files the bricks read.
- \`.dagboard/\`: the app's own files: the settings, the lock with the libraries' versions and runtimes, each brick's metadata, and the dagboards' last results, which git ignores unless a dagboard keeps them in \`dagboards/\`.

The app writes this file when the folder has none, and leaves it to you once you change it.
`;
}

/** `.gitignore` with the paths git leaves out: the text given, with those it lacks added at its end. */
export function gitignoreText(text = ''): string {
  const lines = new Set(text.split(/\r?\n/).map((line) => line.trim()));
  const missing = IGNORED.filter((path) => !lines.has(path) && !lines.has(`/${path}`));
  if (missing.length === 0) {
    return text;
  }
  return `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${missing.join('\n')}\n`;
}
