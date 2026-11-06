// How a port's call fails: as the gateway's generated client rejects, with the `Response` whose
// JSON body is the `google.rpc.Status`, and whose `error` field holds the status too. A backend
// that doesn't speak HTTP, such as backend-worker, builds the same rejection with errorResponse().

import { Code, type RpcStatus } from '@microquant/contracts/rpc';

export { Code, type RpcStatus };

/** A failed call's rejection. */
export type ErrorResponse = Response & { data: null; error: RpcStatus };

// grpc-gateway's runtime.HTTPStatusFromCode
const HTTP_STATUS: Record<number, number> = {
  [Code.OK]: 200,
  [Code.CANCELLED]: 499,
  [Code.UNKNOWN]: 500,
  [Code.INVALID_ARGUMENT]: 400,
  [Code.DEADLINE_EXCEEDED]: 504,
  [Code.NOT_FOUND]: 404,
  [Code.ALREADY_EXISTS]: 409,
  [Code.PERMISSION_DENIED]: 403,
  [Code.RESOURCE_EXHAUSTED]: 429,
  [Code.FAILED_PRECONDITION]: 400,
  [Code.ABORTED]: 409,
  [Code.OUT_OF_RANGE]: 400,
  [Code.UNIMPLEMENTED]: 501,
  [Code.INTERNAL]: 500,
  [Code.UNAVAILABLE]: 503,
  [Code.DATA_LOSS]: 500,
  [Code.UNAUTHENTICATED]: 401,
};

/** The HTTP status the gateway answers a gRPC code with. */
export function httpStatusFromCode(code: number): number {
  return HTTP_STATUS[code] ?? 500;
}

/** The rejection for a call that failed with `status`. */
export function errorResponse(status: RpcStatus): ErrorResponse {
  const response = new Response(JSON.stringify(status), {
    status: httpStatusFromCode(status.code),
    headers: { 'Content-Type': 'application/json' },
  });
  return Object.assign(response, { data: null, error: status });
}

/**
 * The status a port's call failed with: a rejection's `error` field or JSON body, or the status
 * a stream throws. Resolves to undefined for anything else, such as an abort's reason.
 */
export async function statusOfRejection(reason: unknown): Promise<RpcStatus | undefined> {
  if (isStatus(reason)) {
    return reason;
  }
  if (reason instanceof Response) {
    const { error } = reason as Partial<ErrorResponse>;
    if (isStatus(error)) {
      return error;
    }
    try {
      const body: unknown = await reason.clone().json();
      return isStatus(body) ? body : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** google.rpc.ErrorInfo's reason, which tells a client what to do about a failure, and the domain it is unique in. */
export interface ErrorInfo {
  reason: string;
  domain: string;
  /** What the failure is about, such as the bricks a CROSS_SOURCE refusal names, when it says. */
  metadata?: Record<string, string>;
}

const ERROR_INFO = 'type.googleapis.com/google.rpc.ErrorInfo';

/**
 * The ErrorInfo in the details of the status a port's call failed with, as statusOfRejection reads
 * it. Resolves to undefined when the status has none.
 */
export async function errorInfoOfRejection(reason: unknown): Promise<ErrorInfo | undefined> {
  const status = await statusOfRejection(reason);
  const details: unknown[] = Array.isArray(status?.details) ? status.details : [];
  const info = details.find(isErrorInfo);
  const metadata = info && stringsOf((info as { metadata?: unknown }).metadata);
  return info && { reason: info.reason, domain: info.domain, ...(metadata && { metadata }) };
}

// An ErrorInfo's metadata, its string values, or undefined when it has none
function stringsOf(value: unknown): Record<string, string> | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const strings = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  return strings.length > 0 ? Object.fromEntries(strings) : undefined;
}

const isErrorInfo = (value: unknown): value is ErrorInfo & { '@type': string } =>
  typeof value === 'object' && value !== null && (value as { '@type'?: unknown })['@type'] === ERROR_INFO &&
  typeof (value as ErrorInfo).reason === 'string' && typeof (value as ErrorInfo).domain === 'string';

const isStatus = (value: unknown): value is RpcStatus =>
  typeof value === 'object' && value !== null && !(value instanceof Response) &&
  typeof (value as RpcStatus).code === 'number' && typeof (value as RpcStatus).message === 'string';
