// The ports' contract tests: one suite per port, which any implementation runs from its own
// tests with a harness that connects it to a FakeGateway. Each checks that the port calls the
// gateway methods backend-http calls, with the same bodies, and gives back what they answer,
// including failures, streaming order and cancellation.
//
//   describeBackendContract('backend-worker', (gateway) => ({ backend: ..., close: () => ... }));

import { describe } from 'vitest';
import { assistantKeyContract } from './assistant-key.ts';
import { assistantContract } from './assistant.ts';
import { bundlesContract } from './bundles.ts';
import { codeImportContract } from './code-import.ts';
import { codeReviewContract } from './code-review.ts';
import { dagComputeContract } from './dag-compute.ts';
import { dagboardRepositoryContract } from './dagboard-repository.ts';
import { functionCatalogContract } from './function-catalog.ts';
import type { Connect } from './gateway.ts';
import { hostTokensContract } from './host-tokens.ts';
import { runtimeCatalogContract } from './runtime-catalog.ts';
import { settingsRepositoryContract } from './settings-repository.ts';
import { snapshotsContract } from './snapshots.ts';
import { storageContract } from './storage.ts';
import { widgetsContract } from './widgets.ts';

export { aborted, FakeGateway, harness, type Connect, type Connection, type GatewayCall } from './gateway.ts';
export { FakeStorageManager, type StorageConnect } from './storage.ts';
export {
  assistantContract, assistantKeyContract, bundlesContract, codeImportContract, codeReviewContract, dagboardRepositoryContract, dagComputeContract,
  functionCatalogContract, hostTokensContract, runtimeCatalogContract, settingsRepositoryContract, snapshotsContract, storageContract, widgetsContract,
};

/**
 * Runs every port's suite against the implementation `connect` gives. Bundles, AssistantKey,
 * HostTokens, Snapshots, WorkspaceStorage, CodeImport, CodeReview and Widgets, which only the
 * single-user edition has, run on their own (bundlesContract, assistantKeyContract,
 * hostTokensContract, snapshotsContract, storageContract, codeImportContract, codeReviewContract,
 * widgetsContract).
 */
export function describeBackendContract(name: string, connect: Connect): void {
  describe(`${name} meets the port contracts`, () => {
    dagComputeContract(connect);
    functionCatalogContract(connect);
    dagboardRepositoryContract(connect);
    settingsRepositoryContract(connect);
    assistantContract(connect);
    runtimeCatalogContract(connect);
  });
}
