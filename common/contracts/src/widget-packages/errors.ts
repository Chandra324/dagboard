// The error a package file that can't be read gives, and the helpers that make one.

/** Why a package file can't be read, or isn't the one its pin names. */
export class WidgetPackageError extends Error {
  /**
   * `invalid` for a file that isn't a valid package, `newer` for a manifest of a newer format than
   * this app reads, and `changed` for a file whose name, version or SHA-256 isn't its pin's.
   */
  readonly reason: 'invalid' | 'newer' | 'changed';

  constructor(reason: 'invalid' | 'newer' | 'changed', message: string) {
    super(message);
    this.name = 'WidgetPackageError';
    this.reason = reason;
  }
}

export const invalid = (message: string) => new WidgetPackageError('invalid', message);

export const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
