// The places Add a source offers, as Settings' Storage offers them: each git host,
// a git server by its URL and one on this device, where the backend reads them, then each cloud drive, then a folder on this device, for a backend that can add their kind. Each
// gives the part of the request that says where its source is, such as a folder's handle, and the
// dialog adds the name and the title. Neither asks for the access: the backend finds it from the
// place, read-write where the app may write there, else read-only.
import type {
  GitHost,
  SourceDrive,
  WorkspaceSources,
} from '@microquant/api-core';
import { hostedRepo } from '@microquant/contracts/bundles';
import type { AddSourceRequest } from '@microquant/contracts/sources';
import { t } from '@microquant/model/core/i18n/locale';

import { HOST_TOKENS } from '../bundles/share-repo.ts';
import {
  serverLabel,
  serverRepo,
  type ServerKind,
} from '../workspace-storage/RepoChooser.tsx';

/** A source to add, as a place gives it: where it is, without the fields the dialog adds. */
export type LocatedRequest = Omit<
  AddSourceRequest,
  'name' | 'title' | 'access'
>;

export interface SourcePlaceProps {
  sources: WorkspaceSources;
  /**
   * The source the user chose, or undefined while they haven't chosen one, or chose none, and what
   * to do before it's added, such as keeping the token a private repo is read with.
   */
  onRequest(
    request: LocatedRequest | undefined,
    before?: () => Promise<void>
  ): void;
}

/** A place Add a source offers, by the dropdown's value. */
export type SourcePlace =
  | { value: string; label: string; kind: 'git'; host: GitHost }
  | { value: string; label: string; kind: 'server'; server: ServerKind }
  | { value: string; label: string; kind: 'cloud'; drive: SourceDrive }
  | { value: string; label: string; kind: 'folder' };

/** The places the backend can add a source from, in the dropdown's order. */
export function sourcePlaces(
  sources: WorkspaceSources,
  kinds: readonly AddSourceRequest['kind'][],
  drives: readonly SourceDrive[]
): SourcePlace[] {
  return [
    ...(kinds.includes('git')
      ? (Object.keys(HOST_TOKENS) as GitHost[]).map((host) => ({
          value: `repo:${host}`,
          label: HOST_TOKENS[host].label,
          kind: 'git' as const,
          host,
        }))
      : []),
    ...(kinds.includes('git') && sources.gitServers
      ? (['url', 'local'] as const).map((server) => ({
          value: `server:${server}`,
          label: serverLabel(server),
          kind: 'server' as const,
          server,
        }))
      : []),
    ...(kinds.includes('cloud')
      ? drives.map((drive) => ({
          value: `drive:${drive.id}`,
          label: drive.name,
          kind: 'cloud' as const,
          drive,
        }))
      : []),
    ...(kinds.includes('folder') && sources.pickFolder
      ? [
          {
            value: 'folder',
            label: t('Folder on this device'),
            kind: 'folder' as const,
          },
        ]
      : []),
  ];
}

/** What a place's line says it is for. */
export function placeText(place: SourcePlace): string {
  switch (place.kind) {
    case 'git':
      return t("A public repo on {host}, or a private one with your token. Its Logic Bricks run apart from the workspace. It's read at one commit, and your saves are pushed to its branch where your token may push.", { host: place.label });
    case 'server':
      return t("A repo on a git server that speaks git over HTTP, as Gitea, Forgejo and git http-backend do, and allows this app's origin (CORS), with the server's token or none. It's read at one commit, and its Logic Bricks run apart from the workspace.");
    case 'cloud':
      return t('A folder in {drive} with a dagboard repo, or an empty one. A folder shared with you is read as you reviewed it, and its Logic Bricks run apart from the workspace.', { drive: place.label });
    case 'folder':
      return t('A folder on this device with a dagboard repo, or an empty one. A git clone works too, committed with your own git.');
  }
}

/** What the dialog's title field suggests, from the source chosen. */
export function suggestedTitle(request: LocatedRequest): string | undefined {
  if (request.folder) return request.folder.name;
  if (request.drive) return request.drive.name;
  if (request.repo === undefined) return undefined;
  return (
    hostedRepo(request.repo)?.path ??
    serverRepo('url', request.repo)?.path.replace(/\.git$/, '') ??
    serverRepo('local', request.repo)?.path.replace(/\.git$/, '')
  );
}
