import { memo } from 'react';
import { Box, Menu } from '@mantine/core';

import { AddMenuItems, useAddWidget } from '../edit-mode/AddMenu.tsx';
import type { XYPosition } from './graph-model.ts';

/** Where the graph's menu opens: the point in its box, and in the graph's own coordinates */
export interface GraphPointer {
  left: number;
  top: number;
  position: XYPosition;
}

/**
 * The editor's menu at the pointer, where a double-click on the graph opens it: an Input,
 * Logic, Link or Viz Brick, whose node goes at that point. It stays mounted with the
 * graph, so Escape still closes the picker it opens.
 */
function GraphAddAtPointer({
  at,
  onClose,
}: {
  at: GraphPointer | null;
  onClose: () => void;
}) {
  // ** global state ** //
  const add = useAddWidget();

  return (
    <Menu
      opened={at !== null}
      onChange={(opened) => !opened && onClose()}
      position="bottom-start"
      withArrow
      shadow="md"
      width={280}
    >
      <Menu.Target>
        <Box
          pos="absolute"
          left={at?.left ?? 0}
          top={at?.top ?? 0}
          w={1}
          h={1}
          aria-hidden
          style={{ pointerEvents: 'none' }}
        />
      </Menu.Target>
      <Menu.Dropdown data-tour="dagboard-add-menu">
        <AddMenuItems
          onAdd={(kind) => at && add(kind, { graph: at.position })}
        />
      </Menu.Dropdown>
    </Menu>
  );
}

export default memo(GraphAddAtPointer);
