// RuntimeCatalog's contract: ClusterInterfaceService's ListRuntimeEnvironments for the list, and
// ListRuntimeEnvironmentDetails for each runtime's language, version and dependencies, in the JSON of
// the subset of cluster_interface.proto that both editions serve.

import {
  ClusterInterfaceService, type RuntimeEnvironmentDetailsListJson, type RuntimeEnvironmentIdsJson,
} from '@microquant/contracts/shared/cluster_interface_subset';
import { describe, expect, it } from 'vitest';
import { harness, type Connect } from './gateway.ts';
import { expectRejection, failWith, STATUS } from './values.ts';

const CLUSTER = ClusterInterfaceService.typeName;
const PYODIDE = { org: '_root', bucket: 'lib', name: 'pyodide' };
const OTHER = { org: '_root', bucket: 'lib', name: 'other' };
const DEPENDENCIES = [{ name: 'numpy', version: '2.2.5' }];

export function runtimeCatalogContract(connect: Connect): void {
  describe('RuntimeCatalog', () => {
    const setup = harness(connect);

    it('list lists the runtimes, with the language, version and dependencies of each', async () => {
      const { backend, gateway } = setup();
      gateway
        .answer(`${CLUSTER}/ListRuntimeEnvironments`, (): RuntimeEnvironmentIdsJson => ({ ids: [PYODIDE] }))
        .answer(`${CLUSTER}/ListRuntimeEnvironmentDetails`, (): RuntimeEnvironmentDetailsListJson => ({
          items: [{ id: PYODIDE, language: 'python', languageVersion: '3.14.2', dependencies: DEPENDENCIES }],
        }));
      await expect(backend.runtimeCatalog.list('*', '*', '*')).resolves.toEqual([
        { id: PYODIDE, language: 'python', languageVersion: '3.14.2', dependencies: DEPENDENCIES },
      ]);
      expect(gateway.callsTo(`${CLUSTER}/ListRuntimeEnvironments`)).toMatchObject([{ body: { org: '*', bucket: '*', name: '*' } }]);
      expect(gateway.callsTo(`${CLUSTER}/ListRuntimeEnvironmentDetails`)).toMatchObject([{ body: { org: '*', bucket: '*', name: '*' } }]);
    });

    it('list keeps a runtime that the details leave out, with only its id', async () => {
      const { backend, gateway } = setup();
      gateway
        .answer(`${CLUSTER}/ListRuntimeEnvironments`, (): RuntimeEnvironmentIdsJson => ({ ids: [PYODIDE, OTHER] }))
        .answer(
          `${CLUSTER}/ListRuntimeEnvironmentDetails`,
          (): RuntimeEnvironmentDetailsListJson => ({ items: [{ id: PYODIDE, language: 'python', languageVersion: '3.14.2' }] }),
        );
      await expect(backend.runtimeCatalog.list('_root', 'lib', '*')).resolves.toEqual([
        { id: PYODIDE, language: 'python', languageVersion: '3.14.2' },
        { id: OTHER },
      ]);
    });

    it('list survives a failed details call, with only the ids', async () => {
      const { backend, gateway } = setup();
      gateway
        .answer(`${CLUSTER}/ListRuntimeEnvironments`, () => ({ ids: [PYODIDE] }))
        .answer(`${CLUSTER}/ListRuntimeEnvironmentDetails`, failWith(STATUS));
      await expect(backend.runtimeCatalog.list('*', '*', '*')).resolves.toEqual([{ id: PYODIDE }]);
    });

    it("list copies only the descriptor's fields, never the runtime's variables or auth tokens", async () => {
      const { backend, gateway } = setup();
      gateway
        .answer(`${CLUSTER}/ListRuntimeEnvironments`, (): RuntimeEnvironmentIdsJson => ({ ids: [PYODIDE] }))
        // The multi-user edition's details, with fields that the subset leaves out
        .answer(`${CLUSTER}/ListRuntimeEnvironmentDetails`, () => ({
          items: [{
            id: PYODIDE, buildTag: null, buildId: 'b1', language: 'python', languageVersion: '3.14.2', dependencies: [],
            variables: [{ name: 'KEY', value: 'plain', secure: true, hosts: [] }], authTokens: [{ org: '_root' }],
          }],
        }));
      const [runtime] = await backend.runtimeCatalog.list('*', '*', '*');
      expect(Object.keys(runtime!).sort()).toEqual(['dependencies', 'id', 'language', 'languageVersion']);
    });

    it('list rejects with the Response of a failed ListRuntimeEnvironments', async () => {
      const { backend, gateway } = setup();
      gateway
        .answer(`${CLUSTER}/ListRuntimeEnvironments`, failWith(STATUS))
        .answer(`${CLUSTER}/ListRuntimeEnvironmentDetails`, () => ({ items: [] }));
      await expectRejection(backend.runtimeCatalog.list('*', '*', '*'), STATUS);
    });
  });
}
