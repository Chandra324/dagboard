// A dagboard built with an older default library than the app's: the version the runtime
// lock of the bundle it came from named, as the backend keeps it, which a banner over the dagboard
// says, with the library's Logic Bricks it uses that a release since changed or removed, and a link
// to the notes of the app's release. Its nodes out of sync with their bricks keep their own alert,
// where Replace brick… moves them to another brick. Only a backend with sources side by
// side keeps the version, so the multi-user edition shows none. The banner closes until the
// dagboard opens again.
import { useState } from 'react';
import { Alert, Anchor, Stack, Text } from '@mantine/core';
import type { DagboardRef } from '@microquant/api-core';
import {
  parseLibraryVersion,
  storedLibraryBrick,
  type LibraryNote,
} from '@microquant/contracts/sources';
import { formatList, t } from '@microquant/model/core/i18n/locale';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../backend/BackendProvider.tsx';

/** The note for a dagboard, or null. A read that fails counts as none, as a snapshot's does. */
export function useLibraryNote({ org, bucket, id }: DagboardRef) {
  const { workspaceSources } = useBackend();
  return useQuery({
    queryKey: ['library-note', org, bucket, id],
    queryFn: (): Promise<LibraryNote | null> =>
      workspaceSources!.libraryNote!({ org, bucket, id }).catch((e: unknown) => {
        console.error('Error reading the library the dagboard was built with', e);
        return null;
      }),
    enabled:
      workspaceSources?.libraryNote !== undefined &&
      id !== NEW_PAGE_ID &&
      id !== '',
  });
}

/**
 * A library version as the note says it: a semver one, `X.Y.Z`, as itself after a `v`, such as
 * `v1.2.0`; a calendar one, `YYYY.M.N`, as its year and month, such as `2026.03`, and its number in
 * the month after the first, such as `2026.10.2`; any other as it is.
 */
export function libraryVersionText(version: string): string {
  const parsed = parseLibraryVersion(version);
  if (parsed === undefined) return version;
  if (parsed.semver) return `v${version}`;
  const [year, month, n] = parsed.numbers;
  return `${year}.${String(month).padStart(2, '0')}${n !== 1 ? `.${n}` : ''}`;
}

/**
 * Whether `app` is a newer major version of the library than `built`, so that some bricks' inputs
 * or outputs changed between them. The calendar versions count as major 1, which 1.0.0 continued
 * without checking the bricks' APIs.
 */
export function newMajorVersion(built: string, app: string): boolean {
  const major = (version: string) => {
    const parsed = parseLibraryVersion(version);
    return parsed === undefined ? undefined : parsed.semver ? parsed.numbers[0] : 1;
  };
  const [from, to] = [major(built), major(app)];
  return from !== undefined && to !== undefined && to > from;
}

/** A library brick, as the note names it: `<library>/<module.path>`. */
const brickName = (id: string): string => {
  const brick = storedLibraryBrick(id);
  return brick === undefined ? id : `${brick.library}/${brick.path}`;
};

/** What the note says of the bricks, after its first line. */
function libraryNoteLines(note: LibraryNote): string[] {
  const built = libraryVersionText(note.built);
  const changed = note.changed.map(brickName);
  const removed = note.removed.map(brickName);
  const lines: string[] = [];
  if (newMajorVersion(note.built, note.app)) {
    lines.push(t("That's a new major version: some Logic Bricks' inputs or outputs changed."));
  }
  if (changed.length > 0) {
    lines.push(
      t(
        'Since then, the library changed the code of {count, plural, one {the Logic Brick} other {the Logic Bricks}} it uses {bricks}.',
        { count: changed.length, bricks: formatList(changed) }
      )
    );
  }
  if (removed.length > 0) {
    lines.push(
      t('It uses {bricks}, which the library no longer has.', {
        bricks: formatList(removed),
      })
    );
  }
  if (!note.complete) {
    lines.push(
      changed.length + removed.length > 0
        ? t(
            "The app doesn't know every release of the library since {version}, so others it uses may have changed too.",
            { version: built }
          )
        : t(
            "The app doesn't know the library's releases since {version}, so it can't tell which of the Logic Bricks it uses changed.",
            { version: built }
          )
    );
  } else if (changed.length + removed.length === 0) {
    lines.push(t('None of the Logic Bricks it uses changed since.'));
  }
  return lines;
}

export function LibraryNoteBanner({
  dagboard,
  note,
}: {
  dagboard: string;
  note: LibraryNote;
}) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <Alert
      color="blue"
      radius={0}
      title={t('Built with an older library')}
      withCloseButton
      closeButtonLabel={t('Close')}
      onClose={() => setClosed(true)}
      data-testid="library-note"
      className="display-none-during-browser-print"
    >
      <Stack gap={4}>
        <Text size="sm">
          {t(
            '{dagboard} was built with the library of {built}, and this app has {app}.',
            {
              dagboard,
              built: libraryVersionText(note.built),
              app: libraryVersionText(note.app),
            }
          )}
        </Text>
        {libraryNoteLines(note).map((line) => (
          <Text key={line} size="sm">
            {line}
          </Text>
        ))}
        {note.notes !== undefined && (
          <Text size="sm">
            <Anchor
              href={note.notes}
              target="_blank"
              rel="noreferrer"
              data-testid="library-notes"
            >
              {t("What's new in {version}", {
                version: libraryVersionText(note.app),
              })}
            </Anchor>
          </Text>
        )}
      </Stack>
    </Alert>
  );
}
