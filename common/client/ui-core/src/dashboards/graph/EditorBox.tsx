// The graph editor's box, which the editor on our own view gives its handles.
import React, { memo, type ReactNode } from 'react';

import { EditNodeButton } from './EditNodeButton.tsx';
import type { BoxData } from './graph-model.ts';
import RuntimeBox, { handleStyle, type HandlePlace } from './RuntimeBox.tsx';

/** A handle's size in the editor, larger than the read-only graph's dot, so a drag can start on it */
const HANDLE = 12;
const greenFromTheme = '#40c057';

/**
 * A handle the box asks for: an input's (`target`) on its left, or an output's (`source`) on its
 * right, in the middle of the slot's row, or with no slot in the compact box
 */
export interface EditorHandlePlace {
  type: 'source' | 'target';
  /** The slot's name, which none of the compact box's handles has */
  slot?: string;
  'data-tour': string;
  /** Whether a wire can start or end at it */
  connectable: boolean;
  style: React.CSSProperties;
}

/**
 * A node of the graph editor: the read-only graph's box in the full view, with the same layout, type,
 * colours and borders, and the edit controls only editing needs: its edit button, and a
 * handle on each slot that `handle` draws, coloured green where a wire being drawn can end, and red
 * where it can't
 */
function EditorBox({
  data,
  connectable,
  handle,
}: {
  data: BoxData;
  // A handle only takes a wire where the graph lets nodes connect, as the editor's does and the
  // read-only graph's doesn't
  connectable: boolean;
  handle: (place: EditorHandlePlace) => ReactNode;
}) {
  const { selectableSlots, isConnecting } = data;

  const editorHandle = ({ type, slot, top }: HandlePlace) => {
    const place = {
      ...handleStyle,
      width: HANDLE,
      height: HANDLE,
      top,
      [type === 'target' ? 'left' : 'right']: -HANDLE / 2,
    };
    // The compact graph's box: one handle on each side that has slots, with no id, for
    // the wires box to box
    if (slot === undefined) {
      return handle({
        type,
        'data-tour': `${data.label}-${type === 'target' ? 'inputs' : 'outputs'}`,
        connectable: false,
        style: place,
      });
    }
    const isInput = type === 'target';
    const slots = isInput ? data.targets : data.sources;
    const selectable = (
      isInput ? selectableSlots.inputs : selectableSlots.outputs
    ).includes(slot);
    const refused =
      !selectable && isConnecting === (isInput ? 'source' : 'target');
    const failed = isInput && data.errorTargets === slot;
    return handle({
      type,
      slot,
      'data-tour': `${data.label}-${isInput ? 'input' : 'output'}-${slots.find(({ name }) => name === slot)?.type}`,
      connectable,
      style: {
        ...place,
        ...((failed || refused) && { backgroundColor: 'red' }),
        ...(selectable && { backgroundColor: greenFromTheme }),
      },
    });
  };

  return (
    <RuntimeBox
      data={data}
      handle={editorHandle}
      controls={
        !data.readOnly && (
          <EditNodeButton node={data.node} nodeId={data.nodeId} />
        )
      }
    />
  );
}

export default memo(EditorBox);
