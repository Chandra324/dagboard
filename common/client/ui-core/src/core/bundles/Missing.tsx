// The runtimes and Logic Bricks that a bundle's dagboards use and the app lacks, as the preview,
// the import's result and the trust dialog warn of them. They stop nothing: the bricks that need
// them fail when they run, until the app has them.
import { Alert, Stack, Text } from '@mantine/core';
import type { BundlePreview } from '@microquant/api-core';
import { displayText } from '@microquant/contracts/names';
import { t } from '@microquant/model/core/i18n/locale';

/** The runtimes and bricks the app lacks, which stop nothing. */
export function Missing({
  runtimes,
  bricks,
  when,
}: {
  runtimes: BundlePreview['missingRuntimes'];
  bricks: string[];
  when: 'would' | 'will';
}) {
  if (runtimes.length === 0 && bricks.length === 0) return null;
  return (
    <Alert
      color="yellow"
      title={t("Some Logic Bricks won't run yet")}
      data-testid="bundle-missing"
    >
      <Stack gap={4}>
        {runtimes.length > 0 && (
          <Text size="sm">
            {runtimes.length === 1
              ? t(
                  "This app doesn't have the runtime {runtime}, so the Logic Bricks that run in it fail until it has it.",
                  { runtime: runtimeName(runtimes[0]!) }
                )
              : t(
                  "This app doesn't have the runtimes {runtimes}, so the Logic Bricks that run in them fail until it has them.",
                  { runtimes: runtimes.map(runtimeName).join(', ') }
                )}
          </Text>
        )}
        {bricks.length > 0 && (
          <Text size="sm">
            {t(
              'Neither the bundle nor this app has {bricks}, which the dagboards use.',
              { bricks: bricks.map((id) => displayText(id)).join(', ') }
            )}
          </Text>
        )}
        {when === 'would' && (
          <Text size="sm">{t("This doesn't stop the import.")}</Text>
        )}
      </Stack>
    </Alert>
  );
}

// A runtime's id as people read it, such as microquant/pyodide
const runtimeName = ({
  org,
  bucket,
  name,
}: BundlePreview['missingRuntimes'][number]) =>
  displayText(`${org}.${bucket}/${name}`);
