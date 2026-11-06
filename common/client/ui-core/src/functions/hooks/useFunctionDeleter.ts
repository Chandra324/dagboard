import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import { useMutation } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { queryClient } from '../../core/utils/queryClient.tsx';

export default function useFunctionDeleter() {
  const { functionCatalog } = useBackend();
  return useMutation({
    mutationFn: ({ functionId }: { functionId: string }) => {
      return functionCatalog.deleteTemp(functionId);
    },
    onSuccess: (_data, { functionId }) => {
      queryClient.setQueriesData<FunctionInfoJson | undefined>(
        { queryKey: ['function', functionId] },
        (_prev) => undefined
      );
      queryClient.removeQueries({ queryKey: ['functions'] });
    },
  });
}
