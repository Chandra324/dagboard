import { t } from '@microquant/model/core/i18n/locale';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';

import { removeOrgPrefix } from '../../../../functions/utils/fn-utils.ts';

/** What the dialog calls a node: a brick's name, or a widget's label. */
export function nodeTitle(node: NodeType | undefined): string {
  if (node === undefined) return t('a node');
  return node.type === 'function'
    ? removeOrgPrefix(node.functionId)
    : node.label || node.subType;
}
