import { createContext, useContext, type ReactNode } from 'react';

import { hotModuleReplacementWrapper } from '../utils/hotModuleReplacementWrapper.ts';
import type { Scope } from './scope.ts';

const TenantContext = hotModuleReplacementWrapper(
  '__TENANT_CONTEXT__',
  createContext<Scope | null>(null)
);

/** Provides the scope that `useScope()` returns to the tree below it. */
export function TenantProvider({
  scope,
  children,
}: {
  scope: Scope;
  children: ReactNode;
}) {
  return (
    <TenantContext.Provider value={scope}>{children}</TenantContext.Provider>
  );
}

export function useScope(): Scope {
  const scope = useContext(TenantContext);
  if (!scope) throw new Error('Missing TenantProvider in the tree');
  return scope;
}

/** The scope, or null outside a TenantProvider. */
export function useScopeIfAny(): Scope | null {
  return useContext(TenantContext);
}
