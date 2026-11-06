import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import type { Scope } from '../../core/tenant/scope.ts';
import { saveFixture } from '../../functions/input-fixture-cache/utils/input-fixture-db-api.ts';
import { functionNameToInfo } from '../../functions/utils/fn-utils.ts';

interface ViewFunctionNodeCodeProps {
  node: NodeType;
  nodeInputValues: NamedVariable[];
  scope: Scope;
}

export const viewFunctionNodeCodeWithInputs = async ({
  node,
  nodeInputValues,
  scope,
}: ViewFunctionNodeCodeProps) => {
  if (node.type !== 'function') return;

  const hash = await saveFixture(node.functionId, nodeInputValues);

  open(
    `${scope.links.function(functionNameToInfo(node.functionId, scope))}?loadData=${hash}`,
    '_blank'
  );
};
