import { Code, statusOfRejection, type FunctionCatalog } from '@microquant/api-core';

/**
 * Whether the catalog has a brick with the id: one it answers null or NOT_FOUND for, as the
 * single-user edition's does, it hasn't. Rejects as the catalog does otherwise.
 */
export async function brickExists(
  catalog: Pick<FunctionCatalog, 'get'>,
  functionId: string
): Promise<boolean> {
  try {
    return (await catalog.get(functionId)) !== null;
  } catch (error) {
    if ((await statusOfRejection(error))?.code === Code.NOT_FOUND) {
      return false;
    }
    throw error;
  }
}

/** Whether a save rejected because a brick has its id already, as one with disallowOverwrite does. */
export async function isAlreadyExists(rejection: unknown): Promise<boolean> {
  return (await statusOfRejection(rejection))?.code === Code.ALREADY_EXISTS;
}
