import { createContext, useContext, type ReactNode } from 'react';
import type { Backend } from '@microquant/api-core';

import { hotModuleReplacementWrapper } from '../utils/hotModuleReplacementWrapper.ts';

const BackendContext = hotModuleReplacementWrapper(
  '__BACKEND_CONTEXT__',
  createContext<Backend | null>(null)
);

/**
 * Provides the backend that `useBackend()` returns to the tree below it. Route loaders, which run
 * outside the tree, get the same backend from the router's context.
 */
export function BackendProvider({
  backend,
  children,
}: {
  backend: Backend;
  children: ReactNode;
}) {
  return (
    <BackendContext.Provider value={backend}>
      {children}
    </BackendContext.Provider>
  );
}

export function useBackend(): Backend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error('Missing BackendProvider in the tree');
  return backend;
}
