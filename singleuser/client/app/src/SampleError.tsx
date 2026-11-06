// A sample that didn't open: its bundle didn't download or import. Try again runs the
// route's loader again, and All samples loads the gallery, the site's page.
import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useState } from 'react';
import { Alert, Button, Center, Group, Stack, Text } from '@mantine/core';
import { rejectionMessage } from '@microquant/ui-core/core/backend/errors.ts';
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { GALLERY } from './site-pages.ts';

export function SampleError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    let current = true;
    void rejectionMessage(error).then((text) => current && setMessage(text));
    return () => {
      current = false;
    };
  }, [error]);

  return (
    <Center mih="100%" p="xl">
      <Alert color="red" title={t("This sample didn't open")} maw={560} w="100%">
        <Stack gap="sm">
          <Text size="sm">{message}</Text>
          <Group gap="xs">
            <Button size="xs" onClick={() => void router.invalidate()}>
              {t('Try again')}
            </Button>
            <Button size="xs" variant="default" component={Link} {...GALLERY}>
              {t('All samples')}
            </Button>
          </Group>
        </Stack>
      </Alert>
    </Center>
  );
}
