export const isPageError = (err: unknown): err is Error =>
  err instanceof PageError;

export class PageError extends Error {
  message: string;
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.message = message;
    this.status = status;
  }
}
