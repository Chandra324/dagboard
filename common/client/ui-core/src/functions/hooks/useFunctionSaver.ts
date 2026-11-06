import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import { useMutation } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { queryClient } from '../../core/utils/queryClient.tsx';
import { usePersistenceRequest } from '../../core/workspace-storage/workspace-storage.ts';
import { runtimeEnvironmentId } from '../utils/fn-utils.ts';

// Monaco changes \r\n to \n, so code compares without them
const sameCode = (a: string | undefined, b: string | undefined) =>
  a?.replaceAll('\r\n', '\n') === b?.replaceAll('\r\n', '\n');

/**
 * A save refused because the stored brick's code changed since the code the page's edits are
 * based on, as another user, another tab or a folder's sync saved it. The brick's query has the
 * stored brick then, so the page says so, and the user loads it or keeps their edits.
 */
export class BrickChangedElsewhere extends Error {
  name = 'BrickChangedElsewhere';

  constructor() {
    super('The Logic Brick changed elsewhere since it was read');
  }
}

export default function useFunctionSaver() {
  const { functionCatalog } = useBackend();
  const requestPersistence = usePersistenceRequest();
  return useMutation({
    mutationFn: async ({
      functionId,
      runtimeOrgAndEnv,
      code,
      disallowOverwrite,
      parentCode,
    }: {
      functionId: string;
      runtimeOrgAndEnv: string;
      code: string;
      /** Refuses with ALREADY_EXISTS where a brick has the id already, as a new brick's save does. */
      disallowOverwrite?: boolean;
      /**
       * The stored code the edits are based on, for a save in place. The save first reads the
       * stored brick, and refuses with BrickChangedElsewhere when its code is neither this nor the
       * code saved. Without it, as for a new brick or a copy, the save writes at once.
       */
      parentCode?: string;
    }) => {
      if (parentCode !== undefined) {
        // A read that fails, as for a brick deleted elsewhere, leaves the save to the backend
        const stored = await functionCatalog
          .get(functionId)
          .catch(() => undefined);
        if (
          stored != null &&
          !sameCode(stored.code, parentCode) &&
          !sameCode(stored.code, code)
        ) {
          queryClient.setQueryData<FunctionInfoJson>(
            ['function', functionId],
            stored
          );
          throw new BrickChangedElsewhere();
        }
      }
      return functionCatalog.saveTemp(
        functionId,
        code,
        runtimeEnvironmentId(runtimeOrgAndEnv),
        ...(disallowOverwrite ? [{ disallowOverwrite }] : [])
      );
    },
    onSuccess: (data, { functionId, code }) => {
      queryClient.setQueriesData<FunctionInfoJson>(
        { queryKey: ['function', functionId] },
        (prev) => ({
          ...prev,
          metadata: data,
          code,
        })
      );
      queryClient.removeQueries({ queryKey: ['functions'] });
      // The tab has work to lose now, so the browser is asked to keep it
      requestPersistence();
    },
  });
}
