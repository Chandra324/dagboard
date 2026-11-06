// Install from npm's state and actions: the source picked, the package typed, and Install. With
// a backend that checks a package first, Install keeps what the checks found, and the checked
// package's own Install installs that file. Picking another source or typing another package
// drops what was checked. Once a package is installed, it says so and empties the field.
import { useState } from 'react';
import type { CheckedPackage, ListedPackageSource } from '@microquant/api-core';
import {
  parsePackageSpec,
  type PackageSpec,
} from '@microquant/contracts/widget-packages';
import { t } from '@microquant/model/core/i18n/locale';

import { rejectionMessage } from '../../../../core/backend/errors.ts';
import {
  useCheckFromSource,
  useInstallFromSource,
} from '../installedWidgets.tsx';
import {
  installedFromName,
  installSource,
  type SourceKinds,
} from '../package-sources.ts';

/**
 * The install's state for the `sources` listed, with the edition's `kinds`, and whether the
 * backend `checks` a package before it installs it.
 */
export function useInstallFromNpm({
  sources,
  kinds,
  checks,
}: {
  sources: ListedPackageSource[] | undefined;
  kinds: SourceKinds;
  checks: boolean;
}) {
  const [picked, setPicked] = useState<string>();
  const from = installSource(sources, picked);
  const { mutateAsync: install, isPending: installing } =
    useInstallFromSource();
  const { mutateAsync: check, isPending: checking } = useCheckFromSource();
  const [spec, setSpec] = useState('');
  const [checked, setChecked] = useState<CheckedPackage>();
  const [failed, setFailed] = useState<string>();
  const [done, setDone] = useState<string>();

  const installed = (name: string, version: string) => {
    setDone(
      t('Installed {name} {version} from {source}.', {
        name,
        version,
        source: installedFromName(from!, kinds),
      })
    );
    setSpec('');
    setChecked(undefined);
  };
  const submit = async () => {
    setFailed(undefined);
    setDone(undefined);
    setChecked(undefined);
    let request: PackageSpec;
    try {
      request = parsePackageSpec(spec);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
      return;
    }
    try {
      if (checks) {
        setChecked(await check({ url: from!.url, ...request }));
        return;
      }
      const { record } = await install({ url: from!.url, ...request });
      // From a source of the edition's own, by the name asked for, which may stand for several
      // packages installed together
      installed(
        from!.kind !== 'npm' ? request.name : record.name,
        record.version
      );
    } catch (error) {
      setFailed(await rejectionMessage(error));
    }
  };
  // The file checked, by its version and SHA-256, from the source it was checked at
  const installChecked = async ({
    name,
    version,
    sha256,
  }: CheckedPackage['pin']) => {
    setFailed(undefined);
    try {
      await install({ url: from!.url, name, version, sha256 });
      installed(name, version);
    } catch (error) {
      setFailed(await rejectionMessage(error));
    }
  };

  return {
    from,
    spec,
    checked,
    failed,
    done,
    installing,
    checking,
    /** Picks the source at `url`, dropping what was checked. */
    pick: (url: string | null) => {
      setPicked(url ?? undefined);
      setChecked(undefined);
    },
    /** Changes the package typed, dropping what was checked. */
    typeSpec: (value: string) => {
      setSpec(value);
      setChecked(undefined);
    },
    cancelCheck: () => setChecked(undefined),
    submit,
    installChecked,
  };
}
