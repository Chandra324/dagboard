import type { ScalarTypeJson } from '@microquant/contracts/shared/type_system';

import type { ScalarType } from '../../types/LatestWidgetConfig.ts';

export function toScalarType(dataType: ScalarType): ScalarTypeJson {
  switch (dataType) {
    case 'str':
      return 'STRING';
    case 'bool':
      return 'BOOL';
    case 'int':
      return 'INT';
    case 'float':
      return 'FLOAT';
    case 'date':
      return 'DATE';
    case 'datetime':
      return 'DATETIME';
    case 'html':
      return 'HTML';
    case 'markdown':
      return 'MARKDOWN';
    case 'bytes':
      return 'BYTES';
    case 'unknown':
      return 'UNKNOWN';
    default:
      throw new Error(`Unhandled mapping dataType: ${dataType}`);
  }
}

export function fromScalarType(scalarType: ScalarTypeJson): ScalarType {
  switch (scalarType) {
    case 'STRING':
      return 'str';
    case 'BOOL':
      return 'bool';
    case 'INT':
      return 'int';
    case 'FLOAT':
      return 'float';
    case 'DATE':
      return 'date';
    case 'TIMESTAMP':
    case 'DATETIME':
      return 'datetime';
    case 'HTML':
      return 'html';
    case 'MARKDOWN':
      return 'markdown';
    case 'BYTES':
      return 'bytes';
    case 'UNKNOWN':
      return 'unknown';

    default:
      throw new Error(`Unhandled mapping dataType: ${scalarType}`);
  }
}
