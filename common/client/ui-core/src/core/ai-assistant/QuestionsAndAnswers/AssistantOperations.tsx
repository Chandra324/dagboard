import { Anchor, Group, Stack, Text } from '@mantine/core';
import type { ChatOperationJson } from '@microquant/api-core';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { Link } from '@tanstack/react-router';

import { useScope } from '../../tenant/TenantProvider.tsx';
import { madeOnce, operationLine } from '../operations.ts';
import classes from './QuestionsAndAnswers.module.css';

/**
 * What an answer made, as checked steps, such as a Logic Brick created or the dagboard saved, each
 * once, though the answer changed it again.
 */
export const AssistantOperations = ({
  operations,
}: {
  operations: ChatOperationJson[];
}) => {
  // ** global state ** //
  const scope = useScope();

  return (
    <Stack
      component="ol"
      gap={11}
      className={classes.steps}
      data-testid="assistant-operations"
    >
      {madeOnce(operations).map((operation, index) => {
        const { text, to } = operationLine(operation, scope, operations);
        return (
          <Group
            component="li"
            key={index}
            gap={10}
            wrap="nowrap"
            align="flex-start"
          >
            <CustomIconWrapper
              icon="tabler:check"
              size="xs"
              className={classes.check}
            />
            {to ? (
              <Anchor component={Link} to={to} size="sm">
                {text}
              </Anchor>
            ) : (
              <Text size="sm">{text}</Text>
            )}
          </Group>
        );
      })}
    </Stack>
  );
};
