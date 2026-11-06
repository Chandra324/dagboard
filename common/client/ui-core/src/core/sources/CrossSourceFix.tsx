// What to do about a dagboard's save that the backend refused with CROSS_SOURCE: the
// dagboard uses another plain-file source's bricks, and a dagboard uses its own source's, the app's
// libraries' and git libraries', which a save pins. The app never copies a brick between sources,
// since a copy can't carry what its code imports: each brick's code opens, to copy by hand,
// and where they're all one other source's, which the app may write, and the dagboard uses none of
// its own source's, the dagboard may move there. The dialog shows no Iconify icon, as Add a source
// doesn't.
import { Anchor, Button, Group, List, Stack, Text } from '@mantine/core';
import { errorInfoOfRejection } from '@microquant/api-core';
import {
  CROSS_SOURCE,
  sourceOfBrick,
  SOURCES_ERROR_DOMAIN,
  type Source,
} from '@microquant/contracts/sources';
import { t } from '@microquant/model/core/i18n/locale';

import { functionNameToInfo } from '../../functions/utils/fn-utils.ts';
import { useScope } from '../tenant/TenantProvider.tsx';
import { useWorkspaceSources } from './workspace-sources.ts';

/** What a CROSS_SOURCE refusal names: the dagboard's source's namespace, and the other sources' bricks it uses, by their ids. */
interface CrossSource {
  source: string;
  bricks: string[];
}

/** The refusal's source and bricks, when a save rejected with CROSS_SOURCE, else undefined. */
export async function crossSourceOf(
  rejection: unknown
): Promise<CrossSource | undefined> {
  const info = await errorInfoOfRejection(rejection);
  if (info?.domain !== SOURCES_ERROR_DOMAIN || info.reason !== CROSS_SOURCE) {
    return undefined;
  }
  const source = info.metadata?.source;
  const bricks = (info.metadata?.bricks ?? '').split(',').filter(Boolean);
  return source && bricks.length > 0 ? { source, bricks } : undefined;
}

/**
 * The source the dagboard may move to: the one source all of `bricks` are of, where the app may
 * write, when the dagboard uses none of its own source's bricks. Undefined otherwise.
 */
export function moveTarget(
  bricks: readonly string[],
  usesOwn: boolean,
  sources: readonly Source[] | undefined
): Source | undefined {
  if (usesOwn || sources === undefined) return undefined;
  const namespaces = sources.map(({ namespace }) => namespace);
  const of = new Set(
    bricks.map((id) => sourceOfBrick(id, namespaces)?.namespace)
  );
  const [only] = of;
  const target =
    of.size === 1 && only !== undefined
      ? sources.find(({ namespace }) => namespace === only)
      : undefined;
  return target?.status.writable ? target : undefined;
}

export function CrossSourceFix({
  name,
  refused,
  usesOwn,
  onMove,
  onCancel,
}: {
  /** The dagboard's name. */
  name: string;
  refused: CrossSource;
  /** Whether the dagboard uses bricks of its own source, so it can't move to another. */
  usesOwn: boolean;
  /** The dagboard moves to the source of `namespace`. */
  onMove: (namespace: string) => void;
  onCancel: () => void;
}) {
  const scope = useScope();
  const { data: listed } = useWorkspaceSources();
  const sources = listed?.sources;
  const title =
    sources?.find((source) => source.namespace === refused.source)?.title ??
    refused.source;
  const target = moveTarget(refused.bricks, usesOwn, sources);

  return (
    <Stack data-testid="cross-source-fix">
      <Text size="sm">
        {t(
          "{name} is in {source} and uses Logic Bricks from another source. A dagboard can use only its own source's Logic Bricks, the app's libraries and git libraries pinned to a commit.",
          { name, source: title }
        )}
      </Text>
      <List size="sm" data-testid="cross-source-bricks">
        {refused.bricks.map((id) => (
          <List.Item key={id}>
            <Text span ff="monospace" size="sm">
              {id}
            </Text>
            {' · '}
            <Anchor
              size="sm"
              href={scope.links.function(functionNameToInfo(id, scope))}
              target="_blank"
              rel="noopener"
            >
              {t('Open its code')}
            </Anchor>
          </List.Item>
        ))}
      </List>
      <Text size="sm" data-testid="cross-source-copy-by-hand">
        {t(
          "Logic Bricks can't be copied into {source}, since a copy can't bring what its code imports. Copy the code by hand with what it imports, or work in its source.",
          { source: title }
        )}
      </Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={onCancel}>
          {t('Close')}
        </Button>
        {target && (
          <Button
            onClick={() => onMove(target.namespace)}
            data-testid="cross-source-move"
          >
            {t('Move the dagboard to {source}', { source: target.title })}
          </Button>
        )}
      </Group>
    </Stack>
  );
}
