import { t } from '@microquant/model/core/i18n/locale';
import { useMemo, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import { errorCodeToErrorColor } from '@microquant/model/dashboards/utils/converters/error-converter';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';
import { DAGBOARD_FUNCTION_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { useScope } from '../../core/tenant/TenantProvider.tsx';
import {
  BRICK_KINDS,
  brickKindOf,
  isNodeFunctionOfType,
  removeOrgPrefix,
  type BrickKind,
} from '../../functions/utils/fn-utils.ts';
import type { NodeHighlight } from '../graph/graph-model.ts';
import useAllFunctions from '../hooks/useAllFunctions.ts';
import useDashboardStore from '../hooks/useDashboardStore.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { FunctionSelectorButton } from './FunctionSelectorButton.tsx';
import { FunctionWidgetSelectionButton } from './node/function/FunctionWidgetSelectionButton.tsx';
import { useIsLayoutMode } from './useIsLayoutMode.ts';

// The kinds in the order the card and the brick picker list them
const KINDS: BrickKind[] = ['logic', 'link'];

/**
 * Whether a row's label has the filter's text, whatever its case, and without the spaces around
 * it, such as the one a phone's keyboard adds after a word.
 */
export function filterMatches(label: string, filter: string): boolean {
  return label.toLowerCase().includes(filter.trim().toLowerCase());
}

/**
 * The ƒx tab's card, which lists the dagboard's Logic Bricks and Link Bricks, each under its kind's
 * name once it has both, as the brick picker does, and opens the one clicked. Expanded, its
 * title and a line on what it lists are at its top. Collapsed, it's the ƒx icon and Bricks,
 * with a count of its bricks, red where one has an error, and a tooltip on what it shows.
 */
export function EditModeFunctionSelectorCard() {
  // state
  const nodesById = useDagboardContext((s) => s.nodesById);
  const { data: allFunctions } = useAllFunctions();
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const functionErrors = useDashboardStore((state) => state.functionErrors);
  const valuesByNodeId = useDagboardContext((s) => s.valuesByNodeId);
  const isRootDagboard = useDagboardContext((s) => s.isRootDagboard);
  const layoutMode = useIsLayoutMode();
  const scope = useScope();

  // local vars
  const isLayoutMode = isRootDagboard && layoutMode;
  const functionsById = useMemo(
    () =>
      Object.entries(nodesById)
        .filter(([_, node]) => node.type == 'function')
        .reduce((m: Record<number, FunctionNode>, [nodeId, node]) => {
          m[parseInt(nodeId)] = node as FunctionNode; // can cast b/c filter
          return m;
        }, {}),
    [nodesById]
  );
  const hasComputeError = Object.entries(functionsById).some(
    ([nodeId]) => valuesByNodeId[parseInt(nodeId)]?.error != undefined
  );
  const functionNodesByNodeId = Object.entries(functionsById).reduce(
    (m: { [fnId: string]: number[] }, [nodeId, { functionId }]) => {
      const arr = m[functionId] || [];
      arr.push(parseInt(nodeId));
      m[functionId] = arr;
      return m;
    },
    {}
  );
  // A Link Brick is a function node whose brick's metadata says so
  const kindOf = (functionId: string) =>
    brickKindOf(allFunctions?.items?.[functionId]);
  const kinds = KINDS.filter((kind) =>
    Object.keys(functionNodesByNodeId).some((fnId) => kindOf(fnId) === kind)
  );
  const grouped = kinds.length > 1;
  // Its title: the one kind's name, or Bricks where it lists both or none
  const title =
    grouped || kinds.length === 0 ? t('Bricks') : BRICK_KINDS[kinds[0]!].plural;
  const count = Object.keys(functionNodesByNodeId).length;
  const hasErrors = Object.keys(functionErrors).length > 0 || hasComputeError;
  const rowsOf = (kind: BrickKind) =>
    Object.entries(functionNodesByNodeId)
      .filter(([fnIdWithOrg]) => kindOf(fnIdWithOrg) === kind)
      .flatMap(([fnIdWithOrg, nodeIds]) =>
        nodeIds.map((nodeId) => {
          const fnId = removeOrgPrefix(fnIdWithOrg);
          const label = nodeIds.length > 1 ? `${fnId} (${nodeId})` : fnId;
          return { nodeId, label };
        })
      )
      .filter(({ label }) => filterMatches(label, search));

  return (
    <Card
      shadow="md"
      withBorder
      padding={expanded ? 'md' : 'xs'}
      style={{ borderColor: isLayoutMode ? 'green' : undefined }}
    >
      {expanded ? (
        <>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={500}>{title}</Text>
            <ActionIcon onClick={() => setExpanded(false)} aria-label={t('Close')}>
              <CustomIcon icon="tabler:chevron-right" />
            </ActionIcon>
          </Group>
          <Text size="xs" c="dimmed" maw={300} mb="xs" data-tour="dagboard-bricks-about">
            {t(
              "The functions, Logic and Link Bricks, that compute this dagboard's results. Click one to open it."
            )}
          </Text>
          <Group>
            <CustomTextInput
              placeholder={t('Filter')}
              icon={<CustomIcon icon="tabler:filter" />}
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
            />
            <FunctionWidgetSelectionButton label={t('Add')} leftIcon={null} />
          </Group>
          <ScrollArea h={220} w={300}>
            <Stack gap="xs" my="xs">
              {kinds.map((kind) => {
                const rows = rowsOf(kind);
                if (rows.length === 0) {
                  return null;
                }
                return (
                  <Stack
                    key={kind}
                    gap="xs"
                    data-tour={`dagboard-bricks-${kind}`}
                  >
                    {grouped && (
                      <Text size="xs" fw={500} c="dimmed">
                        {BRICK_KINDS[kind].plural}
                      </Text>
                    )}
                    {rows.map(({ nodeId, label }) => {
                      const values = valuesByNodeId[nodeId];
                      const node = functionsById[nodeId]!;
                      const isPrivateFunc = isNodeFunctionOfType(
                        node,
                        'private',
                        scope
                      );
                      const isTempFunc = isNodeFunctionOfType(
                        node,
                        'temporary',
                        scope
                      );
                      const hasError = functionErrors[nodeId] || values?.error;
                      const highlight: NodeHighlight | undefined = hasError
                        ? {
                            color:
                              errorCodeToErrorColor(
                                functionErrors[nodeId] || values?.error?.code
                              ) || 'red',
                            msg:
                              functionErrors[nodeId] ||
                              values?.error?.msg ||
                              t('Error'),
                          }
                        : isPrivateFunc
                          ? {
                              color: 'var(--mantine-color-green-6)',
                              msg: t('Private {brick}', { brick: BRICK_KINDS[kind].name }),
                            }
                          : isTempFunc
                            ? {
                                color: 'var(--mantine-color-green-9)',
                                msg: `User-Defined ${BRICK_KINDS[kind].name}`,
                              }
                            : undefined;

                      return (
                        <Group key={nodeId}>
                          <FunctionSelectorButton
                            nodeId={nodeId}
                            node={node}
                            label={label}
                            icon={BRICK_KINDS[kind].icon}
                            highlight={highlight}
                          />
                        </Group>
                      );
                    })}
                  </Stack>
                );
              })}
            </Stack>
          </ScrollArea>
        </>
      ) : (
        <Tooltip
          label={t('Show the Logic and Link Bricks that compute this dagboard')}
          position="left"
          withArrow
        >
          <Button
            variant="subtle"
            color="gray"
            size="xs"
            px={6}
            onClick={() => setExpanded(true)}
            leftSection={<CustomIcon icon={DAGBOARD_FUNCTION_ICON} />}
            rightSection={
              count > 0 ? (
                <Badge size="sm" circle color={hasErrors ? 'red' : 'gray'}>
                  {count}
                </Badge>
              ) : undefined
            }
            data-tour="dagboard-bricks-tab"
          >
            {t('Bricks')}
          </Button>
        </Tooltip>
      )}
    </Card>
  );
}
