// Where the focus goes as a wire of our own graph view is deleted, so that the keys keep their place:
// its element goes, and the focus would fall to the page, where the next Tab starts again
// from its top.

/** A box's or wire's element in `scope`, found by its data, whatever characters its id has */
export function elementOf(
  scope: ParentNode,
  attribute: 'boxId' | 'wireId',
  id: string
): HTMLElement | SVGElement | undefined {
  return [
    ...scope.querySelectorAll<HTMLElement | SVGElement>(
      attribute === 'boxId' ? '[data-box-id]' : '[data-wire-id]'
    ),
  ].find((element) => element.dataset[attribute] === id);
}

/**
 * What moves the focus once the wire `wireId` is deleted: to the wire after it, else the one
 * before it, else its source box, as the graph in `scope` draws them. It reads the wires around it
 * before the wire goes, and is called once it's gone. Where none takes the focus, such as while the
 * graph is off and inert, the focus stays where it is.
 */
export function focusAfterWire(
  wireId: string,
  sourceBoxId: string,
  scope: ParentNode = document
): () => void {
  const wire = elementOf(scope, 'wireId', wireId);
  const wires = [
    ...scope.querySelectorAll<HTMLElement | SVGElement>('[data-wire-id]'),
  ];
  const at = wire === undefined ? -1 : wires.indexOf(wire);
  const neighbours =
    at === -1
      ? []
      : [wires[at + 1], wires[at - 1]].flatMap((element) =>
          element?.dataset.wireId === undefined ? [] : [element.dataset.wireId]
        );
  const focus = (attribute: 'boxId' | 'wireId', id: string) => {
    const element = elementOf(scope, attribute, id);
    element?.focus({ preventScroll: true });
    return element !== undefined && document.activeElement === element;
  };
  return () => {
    if (!neighbours.some((id) => focus('wireId', id))) {
      focus('boxId', sourceBoxId);
    }
  };
}
