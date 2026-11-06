import { t } from '../../../core/i18n/locale.ts';
import type { ErrorJson } from '@microquant/contracts/shared/wire_types';

import type { ErrorValue } from '../../types/DashboardWrapper.ts';
import { isBlank } from '../string-utils.ts';

type ErrorSeverity = 'high' | 'medium' | 'low' | 'info';
type ErrorColor = 'red' | 'orange' | 'yellow' | 'green';

// Backend Error Codes
export const ERROR_CODE_PARENT_ERROR = 'PARENT_ERROR';
const ERROR_CODE_MISSING_PARENT_OUTPUT = 'MISSING_PARENT_OUTPUT';
export const ERROR_CODE_MISSING_INPUT = 'MISSING_INPUT';

const ERROR_CODES: Record<ErrorSeverity, string[]> = {
  // red
  high: [],
  // orange
  medium: [ERROR_CODE_PARENT_ERROR],
  // yellow
  low: [],
  // green
  info: [],
};

function errorCodeToErrorSeverity(
  code: string | undefined
): ErrorSeverity | undefined {
  if (!code) return undefined;

  for (const [severity, codes] of Object.entries(ERROR_CODES)) {
    if (codes.includes(code)) {
      return severity as ErrorSeverity;
    }
  }
  return 'high';
}

function errorSeverityToErrorColor(
  severity: ErrorSeverity | undefined
): ErrorColor | undefined {
  switch (severity) {
    case 'high':
      return 'red';
    case 'medium':
      return 'orange';
    case 'low':
      return 'yellow';
    case 'info':
      return 'green';
    default:
      return undefined;
  }
}

export function errorCodeToErrorColor(
  code: string | undefined
): ErrorColor | undefined {
  return errorSeverityToErrorColor(errorCodeToErrorSeverity(code));
}

// Where a brick's message says it raised, as bridge-core ends it: " (line 49 in examples/stats.x)"
const RAISED_AT = / \(line \d+ in [^()]*\)$/;

/**
 * Whether a brick's error is one it raised for the values it was given, a ValueError, such as a
 * selected range too short for it: an expected case, which its message explains.
 */
export function isInputError(error: ErrorValue): boolean {
  return error.msg.startsWith('ValueError: ');
}

/**
 * A brick's error as a viewer reads it where it shows: for a ValueError, its text alone,
 * without its class or where the brick raised it, which the error's details and logs keep with its
 * stack trace; any other message as it is.
 */
export function shortErrorMessage(error: ErrorValue): string {
  return isInputError(error)
    ? error.msg.slice('ValueError: '.length).replace(RAISED_AT, '')
    : error.msg;
}

export function fromWireTypesError(
  item: ErrorJson | undefined
): ErrorValue | undefined {
  if (item === undefined) {
    return undefined;
  }

  let msg = item.message;
  if (isBlank(msg)) {
    if (item.code === ERROR_CODE_PARENT_ERROR) {
      const parentIds = item.details?.['parents'];
      if (parentIds) {
        const ids = parentIds.replace(/^\[|\]$/g, '').split(',');
        msg =
          ids.length > 1
            ? t('Parent nodes {names} have error(s)', {
                names: `"${ids.join('", "')}"`,
              })
            : t('Parent node "{name}" has error(s)', { name: ids[0] ?? '' });
      }
    }
    if (item.code === ERROR_CODE_MISSING_PARENT_OUTPUT) {
      const sourceId = item.details?.['source'];
      if (sourceId) {
        msg = t('Parent node "{name}" has missing output(s)', {
          name: sourceId,
        });
      }
    }
    if (item.code === ERROR_CODE_MISSING_INPUT) {
      const sourceId = item.details?.['source'];
      const sourceKey = item.details?.['source_key'];
      const input_key = item.details?.['input_key'];
      if (
        sourceId != undefined &&
        sourceKey != undefined &&
        input_key != undefined
      ) {
        msg = t(
          'Input field "{input}" is required but no value was passed from node "{node}" field "{output}"',
          { input: input_key, node: sourceId, output: sourceKey }
        );
      }
    }
    if (isBlank(msg)) {
      msg = item.code;
    }
  }
  return { code: item.code!, msg: msg!, details: item.details };
}
