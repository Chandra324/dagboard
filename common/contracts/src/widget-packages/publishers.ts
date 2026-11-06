// The publishers packages may come from, and the Widgets methods' requests that list, allow and remove them.

import { MAX_NAME } from './npm.ts';

/**
 * A publisher that packages may come from: an npm scope, such as `@acme`, which allows the
 * packages in it, or an npm user's name, such as `acme-bot`, which allows the packages it maintains.
 * Multi-user admins keep a list per org; the single-user edition keeps the user's with the
 * workspace. A package from npm needs both an allowed publisher and provenance (provenance.ts).
 */
export interface AllowedPublisher {
  channel: 'npm';
  /** `@<scope>`, or an npm user's name. */
  publisher: string;
  /** When it was allowed, in RFC 3339. */
  added: string;
}

// A scope, or a user's name, as npm spells them
const PUBLISHER = /^@?[a-z0-9][a-z0-9._~-]*$/;

/** Whether `publisher` is an npm scope, such as `@acme`, or an npm user's name, as npm spells them. */
export const isPublisher = (publisher: string): boolean => publisher.length <= MAX_NAME && PUBLISHER.test(publisher);

/**
 * The allowed publisher that allows npm's package `name`: its scope, or one of `maintainers`, the
 * npm users the registry lists as the version's maintainers. Undefined when none does.
 */
export function allowedPublisher(
  publishers: readonly AllowedPublisher[], { name, maintainers }: { name: string; maintainers: readonly string[] },
): AllowedPublisher | undefined {
  const scope = /^(@[^/]+)\//.exec(name)?.[1];
  return publishers.find(({ channel, publisher }) => channel === 'npm' && (publisher.startsWith('@') ? publisher === scope : maintainers.includes(publisher)));
}

/** No fields yet. */
export type ListAllowedPublishersRequest = Record<string, never>;

export interface ListAllowedPublishersResponse {
  /** In the order they were allowed. None until the user allows one. */
  publishers: AllowedPublisher[];
}

export interface AddAllowedPublisherRequest {
  channel: 'npm';
  /** An npm scope, such as `@acme`, or an npm user's name, such as `acme-bot` (isPublisher). */
  publisher: string;
}

export interface RemoveAllowedPublisherRequest {
  channel: 'npm';
  /** The publisher, as it's allowed. */
  publisher: string;
}
