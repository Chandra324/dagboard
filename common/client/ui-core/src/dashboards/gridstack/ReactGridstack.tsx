import {
  GridStack,
  type ColumnOptions,
  type GridItemHTMLElement,
  type GridStackNode,
  type GridStackWidget,
} from 'gridstack';

import 'gridstack/dist/gridstack.css';

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';

import {
  dragHelper,
  GRID_MOVING_CLASS,
  settleDrop,
} from './drag-helper.ts';
import { startEdgeScroll } from './edge-scroll.ts';
import { getColumnCount, getSize, type Size } from './gridsize-util.ts';
import { PointerGridEngine } from './pointer-grid-engine.ts';

import './react-gridstack.css';

type ReactGridstackProps = {
  id: string;
  className?: string;
  updateNodes: (size: Size, items: GridItemProps[]) => void;
  items: GridItemWithLayout[];
  disableDrag?: boolean;
  disableResize?: boolean;
  layout?: ColumnOptions;
  gridBottomPadding?: number;
  forcedSize?: Size;
};

const GRID_STACK_ITEM_CONTENT_CLASS = 'grid-stack-item-content';
const GRID_STACK_ITEM_CLASS = 'grid-stack-item';

export function ReactGridstack({
  id: gridId,
  className,
  updateNodes,
  items: initItems,
  disableDrag,
  disableResize,
  forcedSize,
  layout = 'compact',
  gridBottomPadding = 0,
}: ReactGridstackProps) {
  const gridRef = useRef<GridStack | null>(null);
  const [wrapperHeight, setWrapperHeight] = useState<number | undefined>(
    undefined
  );
  const [gridWidth, setGridWidth] = useState<number>(0);
  const disableResizeRef = useRef(disableResize);
  // load() during a drag or resize puts the widget back where it started
  // (gridstack 14), so updateGrid waits for it to end and runs again then
  const skippedUpdateRef = useRef(false);
  const [lastSkippedUpdate, setLastSkippedUpdate] = useState(0);
  const runSkippedUpdate = () => {
    if (skippedUpdateRef.current) {
      skippedUpdateRef.current = false;
      setLastSkippedUpdate((n) => n + 1);
    }
  };

  // Scrolls the dagboard while a widget drags or resizes near its top or bottom edge
  const stopEdgeScrollRef = useRef<() => void>(undefined);
  const stopScrolling = () => {
    stopEdgeScrollRef.current?.();
    stopEdgeScrollRef.current = undefined;
  };
  const startScrolling = () => {
    stopScrolling();
    if (gridRef.current) {
      stopEdgeScrollRef.current = startEdgeScroll(gridRef.current.el);
    }
  };
  useEffect(
    () => () => {
      stopEdgeScrollRef.current?.();
    },
    []
  );

  // this ref is needed b/c gridstack 'off' doesn't seem to work as intended
  // and the update function is only called in the initial render's useEffect (during the creation of the gridRef)
  // so if updateNodes changes and we don't use a ref; the old updateNodes will be used
  const updateNodesRef = useRef({
    updateParent: () => {
      return;
    },
    updateGrid: (_size: Size) => {
      return;
    },
  });

  useEffect(() => {
    updateNodesRef.current = {
      updateParent: () => {
        // const gridItems = (gridRef.current?.save() || []) as GridStackWidget[];
        const gridItems = retrieveGridItemDetails(gridId);
        const size = forcedSize || getSize(gridWidth);

        updateNodes(
          size,
          gridItems.map((item) => {
            return {
              id: item.id!,
              x: item.x || 0,
              y: item.y || 0,
              w: item.w || 1,
              h: item.h || 1,
              gridId,
            };
          })
        );
      },
      updateGrid: (size: Size) => {
        // gridstack's placeholder is in the grid while a widget drags or
        // resizes in it
        if (
          gridRef.current?.el.querySelector(
            ':scope > .grid-stack-placeholder'
          )
        ) {
          skippedUpdateRef.current = true;
          return;
        }
        const initItemsById = initItems.reduce(
          (m: Record<string, GridItemWithLayout>, i) => {
            m[i.id] = i;
            return m;
          },
          {}
        );
        // without their content, which React renders: load() would write it back as text
        const internalItems = (gridRef.current?.save(false) ||
          []) as GridStackWidget[];
        const itemsById = internalItems.reduce(
          (m: Record<string, GridStackWidget>, i) => {
            m[i.id!] = i;
            return m;
          },
          {}
        );
        const addedItems: GridItemWithLayout[] = [];
        const ids = [
          ...new Set([
            ...Object.keys(initItemsById),
            ...Object.keys(itemsById),
          ]),
        ];
        const updateItems = ids.reduce((arr: GridStackWidget[], id) => {
          const initItem = initItemsById[id];
          const item = itemsById[id];

          if (!initItem) {
            // console.log('removed', id);
          } else if (!item) {
            // console.log('added', id);
            addedItems.push(initItem);
          } else {
            const initItemLayout = initItem.layout[size];
            if (
              (item.x || 0) !== initItemLayout.x ||
              (item.y || 0) !== initItemLayout.y ||
              (item.w || 1) !== initItemLayout.w ||
              (item.h || 1) !== initItemLayout.h
            ) {
              // console.log('modified', id, initItemLayout, item);

              arr.push({
                ...item,
                x: initItemLayout.x,
                y: initItemLayout.y,
                w: initItemLayout.w,
                h: initItemLayout.h,
              });
            } else {
              // no change
              arr.push(item);
            }
          }
          return arr;
        }, []);
        gridRef.current?.load(updateItems);
        addedItems.forEach((item) => {
          const id = item.id;
          GridStack.setupDragIn(`#gs-${gridId}-id-${id}`, {
            handle: `.${GRID_STACK_ITEM_CLASS}`,
            appendTo: 'body',
            helper() {
              // we used to get this from the event passed to helper(event); but this was wildly inconsistent and lead to errors
              const gsItem = document.getElementById(`gs-${gridId}-id-${id}`)!;
              gsItem.classList.add('gsi-placeholder');
              const gsItemContent = gsItem.querySelector(
                `.${GRID_STACK_ITEM_CONTENT_CLASS}`
              ) as HTMLElement;
              return dragHelper(gsItem, gsItemContent);
            },
            scroll: false,
          });
          gridRef.current?.makeWidget(`gs-${gridId}-id-${id}`);
        });
        if (addedItems.length > 0) {
          // this is a hack to make sure if an item was added, we abide by the currently set disabledDrag and disabledResize props
          // without this, if we are in preview mode a newly added item will still be draggable (and maybe resizable)
          gridRef.current?.enableMove(true);
          gridRef.current?.enableResize(true);
          gridRef.current?.enableMove(!disableDrag);
          gridRef.current?.enableResize(!disableResize);
        }
      },
    };
  }, [
    updateNodes,
    gridId,
    initItems,
    forcedSize,
    gridWidth,
    disableDrag,
    disableResize,
  ]);

  useEffect(() => {
    disableResizeRef.current = disableResize;
    if (gridRef.current) {
      if (disableDrag === false) {
        setupDragEvent(gridId);
      }
      gridRef.current.enableResize(!disableResize);
      gridRef.current.enableMove(!disableDrag);
      return;
    }
    const col = getColumnCount(gridWidth, forcedSize);
    setupDragEvent(gridId);

    const gs = GridStack.init(
      {
        // without gravity, a widget stays where it's dropped, so its drop
        // preview follows the pointer a cell at a time, down too, and nothing
        // else moves up
        mode: 'float',
        engineClass: PointerGridEngine,
        removable: false,
        animate: false,
        acceptWidgets: true,
        column: col,
        cellHeight: 94,
        margin: 5,
        draggable: { scroll: false },
      },
      `#gs-id-${gridId}`
    );
    if (!gs) {
      return;
    }
    gridRef.current = gs;
    gs.enableResize(!disableResize);
    gs.enableMove(!disableDrag);
    const updateHeight = () => {
      const height = gridHeight(document.getElementById(`gs-id-${gridId}`));
      if (height != undefined && height != wrapperHeight) {
        setWrapperHeight(height);
      }
    };
    updateHeight();

    gs.on('change', (_event: Event, _items: GridStackNode[]) => {
      // console.log('change');
      updateHeight();
    });
    gs.on('dragstart', (_event: Event, _el: GridItemHTMLElement) => {
      // console.log('dragstart');
      document.documentElement.classList.add(GRID_MOVING_CLASS);
      startScrolling();
    });
    gs.on('drag', (_event: Event, _el: GridItemHTMLElement) => {
      // console.log('drag', _event);
    });
    gs.on('dragstop', (_event: Event, _el: GridItemHTMLElement) => {
      // console.log('dragstop');
      // console.log({ disableResize, ref: gridRef.current });
      if (gridRef.current && !disableResizeRef.current) {
        // console.log('202 fired');
        gridRef.current.enableResize(true);
      }
      _el.classList.remove('gsi-placeholder');
      document.documentElement.classList.remove(GRID_MOVING_CLASS);
      settleDrop(_el);
      updateNodesRef.current.updateParent();
      updateHeight();
      stopScrolling();
      runSkippedUpdate();
    });
    gs.on('resize', (_event: Event, _el: GridItemHTMLElement) => {
      // console.log('resize');
      updateHeight();
    });
    gs.on('resizestart', (_event: Event, _el: GridItemHTMLElement) => {
      // console.log('resizestart');
      document.documentElement.classList.add(GRID_MOVING_CLASS);
      startScrolling();
    });
    gs.on('resizestop', (_event: Event, _el: GridItemHTMLElement) => {
      // console.log('resizestop');
      document.documentElement.classList.remove(GRID_MOVING_CLASS);
      stopScrolling();
      updateNodesRef.current.updateParent();
      updateHeight();
      runSkippedUpdate();
    });

    gs.on('added', (_event: Event, _items: GridStackNode[]) => {
      // console.log('added');
      updateHeight();
    });

    gs.on('removed', (_event: Event, _items: GridStackNode[]) => {
      // console.log('removed');
      updateHeight();
      stopScrolling();
      runSkippedUpdate();
    });
    gs.on(
      'dropped',
      (
        _event: Event,
        _previousWidget: GridStackNode | undefined,
        _newWidget: GridStackNode
      ) => {
        // console.log('dropped');
        updateNodesRef.current.updateParent();
        updateNodesRef.current.updateGrid(
          forcedSize || getSize(gridRef.current?.el.clientWidth || 0)
        );
        updateHeight();
      }
    );
  }, [
    gridId,
    disableDrag,
    disableResize,
    wrapperHeight,
    forcedSize,
    gridWidth,
  ]);

  // The grid sets its own height as its rows change, and its wrapper takes it: also when a new
  // layout size loads other rows, which gridstack lays out without any event. Not while a widget
  // drags or resizes, though: a dragged widget's grid grows a row at a time ahead of its drop
  // preview, and a wrapper that followed it would push the panels below away from the pointer, so
  // the widget could never reach them. The wrappers take their grids' heights once it's dropped,
  // and a resize sets its own grid's as it goes.
  useEffect(() => {
    const el = gridRef.current?.el;
    if (!el) {
      return;
    }
    const observer = new MutationObserver(() => {
      if (document.documentElement.classList.contains(GRID_MOVING_CLASS)) {
        return;
      }
      const height = gridHeight(el);
      if (height != undefined) {
        setWrapperHeight(height);
      }
    });
    observer.observe(el, { attributes: true, attributeFilter: ['style'] });
    // for the end of a drag or resize, which takes the class off the page
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => {
      observer.disconnect();
    };
  }, [gridId]);

  useEffect(() => {
    updateNodesRef.current.updateGrid(forcedSize || getSize(gridWidth));
  }, [initItems, gridId, forcedSize, gridWidth, lastSkippedUpdate]);

  useEffect(() => {
    const resizeGrid = () => {
      if (gridRef.current !== null) {
        const gs = gridRef.current;
        const col = getColumnCount(gridWidth, forcedSize);
        const currentCol = gs.getColumn();
        if (currentCol !== col) {
          gs.column(col, 'none');
          updateNodesRef.current.updateGrid(forcedSize || getSize(gridWidth));
        }
      }
    };
    resizeGrid();
    window.addEventListener('resize', resizeGrid);
    return () => {
      window.removeEventListener('resize', resizeGrid);
    };
  }, [layout, forcedSize, gridWidth]);

  useEffect(() => {
    const width = gridRef.current?.el.clientWidth;
    if (width != undefined && width != gridWidth) {
      setGridWidth(width);
    }
  }, [gridWidth]);

  return (
    <div
      className="grid-stack-wrapper"
      style={{
        height:
          wrapperHeight == undefined
            ? undefined
            : `${wrapperHeight + gridBottomPadding}px`,
      }}
    >
      <div
        className={`grid-stack` + (className ? ` ${className}` : '')}
        id={`gs-id-${gridId}`}
      >
        {initItems.map((item) => (
          <GridItem
            {...item}
            {...item.layout[forcedSize || getSize(gridWidth)]}
            key={item.id}
            onMouseDown={() => {
              if (gridRef.current && !disableResize) {
                gridRef.current.enableResize(false);
                // console.log('elements mouse down');
              }
            }}
            onMouseUp={() => {
              // onDragStart gridstack will remove the element and this event so it doesnt actually get fired
              // to work around we enable the resize on the gridstack managed drag stop event
              if (gridRef.current && !disableResize) {
                gridRef.current.enableResize(true);
                // console.log('elements mouse up');
              }
            }}
          />
        ))}
      </div>
    </div>
  );
}

type GridItemWithLayout = {
  children: ReactNode;
  id: string;
  gridId: string;
  layout: Record<Size, { x: number; y: number; h: number; w: number }>;
};

export type GridItemProps = {
  gridId: string;
  id: string;
  x: number;
  y: number;
  h: number;
  w: number;
  children?: ReactNode;
  onMouseDown?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onMouseUp?: (event: ReactMouseEvent<HTMLDivElement>) => void;
};

function GridItem({
  gridId,
  id,
  x,
  y,
  w,
  h,
  children,
  onMouseDown,
  onMouseUp,
}: GridItemProps) {
  return (
    <div
      className={GRID_STACK_ITEM_CLASS}
      id={`gs-${gridId}-id-${id}`}
      gs-id={id}
      gs-x={x}
      gs-y={y}
      gs-w={w}
      gs-h={h}
      onMouseDown={onMouseDown}
      onMouseUp={onMouseUp}
    >
      <div className={GRID_STACK_ITEM_CONTENT_CLASS}>{children}</div>
    </div>
  );
}

/** The height in pixels gridstack gives its grid, which is its rows', if it gave one */
function gridHeight(el: HTMLElement | null): number | undefined {
  const height = el?.style.getPropertyValue('height');
  return height ? parseInt(height) : undefined;
}

/**
 * used instead of (new GridStack()).save() b/c this function doesn't always return the latest values
 * namely, this returns wrong values when resizing and after (new GridStack()).columns(col) is called
 */
function retrieveGridItemDetails(gridId: string): GridStackWidget[] {
  const grid = document.getElementById(`gs-id-${gridId}`);
  return Array.from(grid?.getElementsByClassName('grid-stack-item') || []).map(
    (el) => {
      return {
        id: el.getAttribute('gs-id')!,
        x: parseInt(el.getAttribute('gs-x') || '0'),
        y: parseInt(el.getAttribute('gs-y') || '0'),
        w: parseInt(el.getAttribute('gs-w') || '1'),
        h: parseInt(el.getAttribute('gs-h') || '1'),
      };
    }
  );
}

function setupDragEvent(gridId: string) {
  const gridItems =
    document
      .getElementById(`gs-id-${gridId}`)
      ?.getElementsByClassName('grid-stack-item') || [];
  for (let i = 0; i < gridItems.length; i++) {
    const gridItem = gridItems[i]!;
    if (
      gridItem.id === '' ||
      gridItem.id === undefined ||
      gridItem.id === null
    ) {
      continue;
    }
    GridStack.setupDragIn(`#${gridItem.id}`, {
      handle: `.${GRID_STACK_ITEM_CLASS}`,
      appendTo: 'body',
      helper() {
        // we used to get this from the event passed to helper(event); but this was wildly inconsistent and lead to errors
        const gsItem = document.getElementById(gridItem.id)!;
        gsItem.classList.add('gsi-placeholder');
        const gsItemContent = gsItem.querySelector(
          `.${GRID_STACK_ITEM_CONTENT_CLASS}`
        ) as HTMLElement;
        return dragHelper(gsItem, gsItemContent);
      },
      scroll: false,
    });
  }
}
