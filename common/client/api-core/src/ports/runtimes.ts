// The runtimes bricks run in, and the catalogue that lists them.

import type { ApplicationDependencyJson, RuntimeDescriptorJson, RuntimeEnvironmentIdJson } from '@microquant/contracts/shared/runtime';

/** A runtime environment's id. */
export type RuntimeEnvironmentId = RuntimeEnvironmentIdJson;

/** A package installed in a runtime, with its version. */
export type ApplicationDependency = ApplicationDependencyJson;

/** A runtime as the catalogue lists it: `mq.runtime.RuntimeDescriptor`. */
export type RuntimeDescriptor = RuntimeDescriptorJson;

export interface RuntimeCatalog {
  /**
   * Lists the runtimes that match, with their language and version where the backend knows them.
   * "*" matches any org, bucket or name.
   */
  list(org: string, bucket: string, name: string): Promise<RuntimeDescriptor[]>;
}
