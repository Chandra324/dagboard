// The package registries' list and its changes: Add npm's public registry and Remove, with why
// the last change failed, which the next change clears.
import { useState } from 'react';
import { NPM_REGISTRY } from '@microquant/contracts/widget-packages';

import { rejectionMessage } from '../../../../core/backend/errors.ts';
import {
  useAddPackageSource,
  usePackageSources,
  useRemovePackageSource,
} from '../installedWidgets.tsx';

/** The sources, whether npm's public registry is one, and the changes the user makes to them. */
export function usePackageSourcesEditor() {
  const { data: sources = [], isPending, error } = usePackageSources();
  const { mutateAsync: add, isPending: adding } = useAddPackageSource();
  const { mutateAsync: remove, isPending: removing } = useRemovePackageSource();
  const [failed, setFailed] = useState<string>();

  const change = (request: Promise<unknown>) => {
    setFailed(undefined);
    request.catch(async (err: unknown) =>
      setFailed(await rejectionMessage(err))
    );
  };

  return {
    sources,
    isPending,
    error,
    npmAdded: sources.some(({ url }) => url === NPM_REGISTRY),
    adding,
    removing,
    failed,
    addNpm: () => change(add(NPM_REGISTRY)),
    remove: (url: string) => change(remove(url)),
  };
}
