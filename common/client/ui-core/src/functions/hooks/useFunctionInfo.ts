import { t } from '@microquant/model/core/i18n/locale';
import type { FunctionCatalog } from '@microquant/api-core';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { PYTHON_TEMPLATE } from '../brick-language.ts';

const defaultData: FunctionInfoJson = {
  code: PYTHON_TEMPLATE,
  metadata: { doc: '', inputs: [], outputs: [] },
};

export const functionInfoQueryOptions = (
  functionCatalog: FunctionCatalog,
  functionId: string
) => {
  return queryOptions({
    queryKey: ['function', functionId],
    queryFn: () =>
      new Promise<FunctionInfoJson>((resolve, reject) => {
        functionCatalog
          .get(functionId)
          .then((result) => {
            if (result == null) {
              reject(new Error(t('Logic Brick not found')));
            } else {
              resolve(result);
            }
          })
          .catch((err) => reject(err));
      }),
    initialData: () => (functionId == '' ? defaultData : undefined),
    enabled: functionId != '',
  });
};

export default function useFunctionInfo(functionId: string) {
  const { functionCatalog } = useBackend();
  return useQuery(functionInfoQueryOptions(functionCatalog, functionId));
}
