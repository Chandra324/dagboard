// The repo and commit a widget package was built from, linked, as its provenance attestation
// says: for a package the install checked, and for one installed.
import { Anchor, Text } from '@mantine/core';
import type { PackageProvenance } from '@microquant/api-core';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';

/** The repo and commit a package was built from, linked, as its provenance says. */
export function BuiltFrom({ provenance }: { provenance: PackageProvenance }) {
  return (
    <Text size="xs" c="dimmed" data-testid="widget-provenance">
      {tNodes('Built from {repository} at {commit}, per its provenance.', {
        repository: (
          <Anchor
            key="repository"
            size="xs"
            href={provenance.repository}
            target="_blank"
            rel="noopener noreferrer"
          >
            {provenance.repository.replace(/^https:\/\//, '')}
          </Anchor>
        ),
        commit: (
          <Anchor
            key="commit"
            size="xs"
            href={commitUrl(provenance)}
            target="_blank"
            rel="noopener noreferrer"
            title={provenance.commit}
          >
            {provenance.commit.slice(0, 12)}
          </Anchor>
        ),
      })}
    </Text>
  );
}

/**
 * Where a commit of a repo on GitHub or GitLab is shown, as a provenance attestation names them both.
 */
const commitUrl = ({ repository, commit }: PackageProvenance) =>
  repository.startsWith('https://gitlab.com/')
    ? `${repository}/-/commit/${commit}`
    : `${repository}/commit/${commit}`;
