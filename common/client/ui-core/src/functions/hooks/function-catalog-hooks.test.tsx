// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import type { FunctionCatalog } from '@microquant/api-core';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot, type Root } from 'react-dom/client';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { BackendProvider } from '../../core/backend/BackendProvider.tsx';
import { fakeBackend } from '../../core/backend/fake-backend.ts';
import type { Scope } from '../../core/tenant/scope.ts';
import { TenantProvider } from '../../core/tenant/TenantProvider.tsx';
import { queryClient } from '../../core/utils/queryClient.tsx';
import useAllFunctions from '../../dashboards/hooks/useAllFunctions.ts';
import { PYTHON_TEMPLATE } from '../brick-language.ts';
import useFunctionDeleter from './useFunctionDeleter.ts';
import useFunctionInfo from './useFunctionInfo.ts';
import useFunctionSaver, { BrickChangedElsewhere } from './useFunctionSaver.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// A scope with no orgs, as the single-user edition provides it
const NO_ORGS: Scope = {
  org: 'local',
  rootOrg: 'local',
  privateBucket: 'mine',
  links: {
    home: () => '/',
    dashboards: () => '/dashboards',
    dashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    storedDashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    function: (fnInfo) => `/functions/${fnInfo.bucket}/${fnInfo.name}`,
    pagePath: (pathname) => pathname,
  },
};

const FUNCTION_ID = 'acme.shared/prices';
const CODE = "def handle() -> str:\n    return 'Hello world!'";
const METADATA = { doc: 'Says hello', inputs: [], outputs: [] };

let root: Root;

/** Renders the hook with a fake FunctionCatalog, and returns what it last returned. */
function renderHook<T>(
  hook: () => T,
  functionCatalog: Partial<FunctionCatalog>
): { current: T } {
  const result = {} as { current: T };
  function HookProbe() {
    result.current = hook();
    return null;
  }
  act(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <BackendProvider backend={fakeBackend({ functionCatalog })}>
          <TenantProvider scope={NO_ORGS}>
            <HookProbe />
          </TenantProvider>
        </BackendProvider>
      </QueryClientProvider>
    )
  );
  return result;
}

/** Lets React Query settle the requests it made, and React render what they returned. */
async function waitFor(assertion: () => void) {
  await vi.waitFor(async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    assertion();
  });
}

beforeAll(() => {
  // A failed read fails at once, without React Query's retries
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
});

beforeEach(() => {
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
});

describe('useAllFunctions', () => {
  it("lists the functions of the scope's one org through the catalog", async () => {
    const functions = { items: { [FUNCTION_ID]: METADATA } };
    const list = vi.fn(async () => functions);

    const result = renderHook(() => useAllFunctions(), { list });

    await waitFor(() => expect(result.current.data).toEqual(functions));
    expect(list).toHaveBeenCalledWith('local');
    expect(queryClient.getQueryData(['functions'])).toEqual(functions);
  });
});

describe('useFunctionInfo', () => {
  it('reads the function through the catalog', async () => {
    const info = { code: CODE, metadata: METADATA };
    const get = vi.fn(async () => info);

    const result = renderHook(() => useFunctionInfo(FUNCTION_ID), { get });

    await waitFor(() => expect(result.current.data).toEqual(info));
    expect(get).toHaveBeenCalledWith(FUNCTION_ID);
    expect(queryClient.getQueryData(['function', FUNCTION_ID])).toEqual(info);
  });

  it('fails when the catalog has no such function', async () => {
    const result = renderHook(() => useFunctionInfo(FUNCTION_ID), {
      get: async () => null,
    });

    await waitFor(() =>
      expect(result.current.error).toEqual(new Error('Logic Brick not found'))
    );
  });

  it('starts a new function from a template, without asking the catalog', async () => {
    // The fake catalog has no get, so a call would fail the query
    const result = renderHook(() => useFunctionInfo(''), {});

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.code).toBe(PYTHON_TEMPLATE);
  });
});

describe('useFunctionSaver', () => {
  it('saves the code with its runtime, and caches the metadata the catalog read', async () => {
    const saved = { ...METADATA, doc: 'Says hello again' };
    const saveTemp = vi.fn(async () => saved);
    queryClient.setQueryData<FunctionInfoJson>(['function', FUNCTION_ID], {
      code: 'old code',
      metadata: METADATA,
    });
    queryClient.setQueryData(['functions'], { items: {} });

    const result = renderHook(() => useFunctionSaver(), { saveTemp });
    await act(() =>
      result.current.mutateAsync({
        functionId: FUNCTION_ID,
        runtimeOrgAndEnv: 'acme.shared.python/py312',
        code: CODE,
      })
    );

    // The org holds no dot, and the bucket may
    expect(saveTemp).toHaveBeenCalledWith(FUNCTION_ID, CODE, {
      org: 'acme',
      bucket: 'shared.python',
      name: 'py312',
    });
    expect(queryClient.getQueryData(['function', FUNCTION_ID])).toEqual({
      code: CODE,
      metadata: saved,
    });
    expect(queryClient.getQueryData(['functions'])).toBeUndefined();
  });

  it('refuses a save in place once the stored code changed elsewhere, and caches the stored brick', async () => {
    const theirs = { code: 'their code', metadata: METADATA };
    const get = vi.fn(async () => theirs);
    const saveTemp = vi.fn(async () => METADATA);
    queryClient.setQueryData<FunctionInfoJson>(['function', FUNCTION_ID], {
      code: 'old code',
      metadata: METADATA,
    });

    const result = renderHook(() => useFunctionSaver(), { get, saveTemp });
    await act(() =>
      expect(
        result.current.mutateAsync({
          functionId: FUNCTION_ID,
          runtimeOrgAndEnv: 'acme.shared.python/py312',
          code: CODE,
          parentCode: 'old code',
        })
      ).rejects.toBeInstanceOf(BrickChangedElsewhere)
    );

    expect(get).toHaveBeenCalledWith(FUNCTION_ID);
    expect(saveTemp).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['function', FUNCTION_ID])).toEqual(theirs);
  });

  it('saves in place when the stored code is the one the edits started from, or the one saved', async () => {
    for (const stored of ['old code\r\n', CODE]) {
      const get = vi.fn(async () => ({ code: stored, metadata: METADATA }));
      const saveTemp = vi.fn(async () => METADATA);
      const result = renderHook(() => useFunctionSaver(), { get, saveTemp });
      await act(() =>
        result.current.mutateAsync({
          functionId: FUNCTION_ID,
          runtimeOrgAndEnv: 'acme.shared.python/py312',
          code: CODE,
          parentCode: 'old code\n',
        })
      );
      expect(saveTemp).toHaveBeenCalledTimes(1);
    }
  });
});

describe('useFunctionDeleter', () => {
  it('deletes the function through the catalog, and drops the cached list', async () => {
    const deleteTemp = vi.fn(async () => undefined);
    queryClient.setQueryData(['functions'], { items: {} });

    const result = renderHook(() => useFunctionDeleter(), { deleteTemp });
    await act(() => result.current.mutateAsync({ functionId: FUNCTION_ID }));

    expect(deleteTemp).toHaveBeenCalledWith(FUNCTION_ID);
    expect(queryClient.getQueryData(['functions'])).toBeUndefined();
  });

  it("asks the catalog not to replace a brick with the id, for a new brick's save", async () => {
    const saveTemp = vi.fn(async () => METADATA);
    const result = renderHook(() => useFunctionSaver(), { saveTemp });
    await act(() =>
      result.current.mutateAsync({
        functionId: FUNCTION_ID,
        runtimeOrgAndEnv: 'acme.shared.python/py312',
        code: CODE,
        disallowOverwrite: true,
      })
    );

    expect(saveTemp).toHaveBeenCalledWith(
      FUNCTION_ID,
      CODE,
      { org: 'acme', bucket: 'shared.python', name: 'py312' },
      { disallowOverwrite: true }
    );
  });
});
