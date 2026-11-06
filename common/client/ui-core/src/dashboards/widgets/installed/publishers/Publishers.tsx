// The publishers packages may come from, for a backend that keeps them: npm scopes, such as
// `@acme`, and npm users, such as `acme-bot`, none until the user allows one, and Remove, which
// keeps the packages installed. A backend whose publishers the user can't change lists them with
// no Allow or Remove, in the edition's words.
import {
  Button,
  Group,
  Input,
  Paper,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import type { AllowedPublisher } from '@microquant/api-core';
import { formatDate, t } from '@microquant/model/core/i18n/locale';

import { useBackend } from '../../../../core/backend/BackendProvider.tsx';
import { isSubmitEnter } from '../../../../core/utils/keyboard.ts';
import { useWidgetSources } from '../useWidgetSources.ts';
import { usePublishersEditor } from './usePublishersEditor.ts';

/**
 * The publishers packages may come from: npm scopes, such as `@acme`, and npm users, such as
 * `acme-bot`, none until the user allows one, and Remove, which keeps the packages installed.
 */
export function Publishers() {
  const { widgets } = useBackend();
  const { words } = useWidgetSources();
  const { add: canAllow, remove: canRemove } = widgets!.publishers!;
  const {
    publishers,
    isPending,
    error,
    publisher,
    setPublisher,
    allowing,
    removing,
    failed,
    submit,
    remove,
  } = usePublishersEditor();

  return (
    <Input.Wrapper
      label={t('Publishers')}
      description={
        canAllow
          ? t(
              'The npm scopes, such as @acme, and npm users, such as acme-bot, that packages may come from. Removing one keeps its packages.'
            )
          : words.publishersHelp
      }
    >
      {!isPending && error === null && publishers.length === 0 && (
        <Text size="sm" mt={4} data-testid="no-publishers">
          {t('None yet.')}
        </Text>
      )}
      <Stack gap="xs" mt={4}>
        {publishers.map((entry) => (
          <PublisherRow
            key={entry.publisher}
            entry={entry}
            removable={!!canRemove}
            removing={removing}
            onRemove={() => void remove(entry.publisher)}
          />
        ))}
      </Stack>
      {canAllow && (
        <Group gap="xs" mt="xs" wrap="nowrap">
          <TextInput
            size="xs"
            style={{ flex: 1 }}
            aria-label={t('Publisher')}
            // eslint-disable-next-line i18n/no-literal-text -- an npm scope, as typed
            placeholder="@acme"
            value={publisher}
            data-testid="publisher"
            onChange={(event) => setPublisher(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (isSubmitEnter(event) && publisher.trim() !== '')
                void submit();
            }}
          />
          <Button
            variant="default"
            size="xs"
            fw={400}
            loading={allowing}
            disabled={publisher.trim() === ''}
            data-testid="allow-publisher"
            onClick={() => void submit()}
          >
            {t('Allow')}
          </Button>
        </Group>
      )}
      {error !== null && (
        <Text size="xs" c="red" mt={4} data-testid="publishers-failed">
          {t("Couldn't list the publishers.")}
        </Text>
      )}
      {failed !== undefined && (
        <Text size="xs" c="red" mt={4} data-testid="publisher-failed">
          {t("Couldn't change the publishers: {error}", { error: failed })}
        </Text>
      )}
    </Input.Wrapper>
  );
}

/** What the user reads of a publisher: an npm scope or an npm user. */
const publisherKind = ({ publisher }: AllowedPublisher) =>
  publisher.startsWith('@') ? 'scope' : 'user';

/** A publisher: its name, whether it's a scope or a user with when it was allowed, and Remove. */
function PublisherRow({
  entry,
  removable,
  removing,
  onRemove,
}: {
  entry: AllowedPublisher;
  removable: boolean;
  removing: boolean;
  onRemove: () => void;
}) {
  return (
    <Paper withBorder p="xs" data-testid="allowed-publisher">
      <Group justify="space-between" wrap="nowrap">
        <Stack gap={2}>
          <Text size="sm" fw={500}>
            {entry.publisher}
          </Text>
          <Text size="xs" c="dimmed">
            {t(
              '{kind, select, scope {npm scope} other {npm user}}, allowed on {date}',
              {
                kind: publisherKind(entry),
                date: formatDate(new Date(entry.added)),
              }
            )}
          </Text>
        </Stack>
        {removable && (
          <Button
            variant="subtle"
            color="red"
            size="xs"
            loading={removing}
            data-testid="remove-publisher"
            onClick={onRemove}
          >
            {t('Remove')}
          </Button>
        )}
      </Group>
    </Paper>
  );
}
