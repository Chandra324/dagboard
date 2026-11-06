import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

/**
 * What viewers changed in a dagboard's widgets, such as the groups a drill-down table has expanded,
 * by the widget's key and the state's name. ui-core keeps one for each dagboard while it's open, so
 * that a widget drawn anew, as each is when the dagboard switches to its report, shows what the
 * viewer left it showing.
 */
export type ViewStates = Map<string, unknown>;

const ViewStatesContext = createContext<ViewStates | undefined>(undefined);
const ViewStateKeyContext = createContext<string | undefined>(undefined);

/** Keeps what viewers change in the widgets below it. */
export const ViewStatesProvider = ViewStatesContext.Provider;

/** Names the widget below it among its dagboard's, as ui-core does with its node's id. */
export const ViewStateKeyProvider = ViewStateKeyContext.Provider;

/**
 * A state of the widget's, as React's useState gives one, that its dagboard's ViewStates keep, so
 * that it outlives the widget. A widget without them, such as one showing a brick's output, keeps
 * it only while it's drawn.
 */
export function useViewState<T>(
  name: string,
  initial: () => T
): [T, (value: T) => void] {
  const states = useContext(ViewStatesContext);
  const widget = useContext(ViewStateKeyContext);
  const key = widget === undefined ? undefined : `${widget} ${name}`;
  const kept = states !== undefined && key !== undefined;
  const [value, setValue] = useState<T>(() =>
    kept && states.has(key) ? (states.get(key) as T) : initial()
  );
  const set = useCallback(
    (next: T) => {
      if (kept) {
        states.set(key, next);
      }
      setValue(next);
    },
    [kept, states, key]
  );
  return [value, set];
}

/**
 * How the dagboard clears what a viewer selected in its widgets, as each widget's own Reset zoom
 * does, by the widget's key and the output the selection is sent as (`selectionKey`): a brick that
 * can't use a chart's range offers it in the widgets it leaves empty. ui-core keeps one for each
 * dagboard while it's open, with its ViewStates.
 */
export type SelectionResets = Map<string, () => void>;

/** The key of a widget's reset for one of its outputs, in its dagboard's SelectionResets. */
export function selectionKey(widget: string, output: string): string {
  return `${widget} ${output}`;
}

const SelectionResetsContext = createContext<SelectionResets | undefined>(
  undefined
);

/** Keeps how to clear the selections of the widgets below it. */
export const SelectionResetsProvider = SelectionResetsContext.Provider;

/** The dagboard's ways to clear its widgets' selections, by `selectionKey`. */
export function useSelectionResets(): SelectionResets | undefined {
  return useContext(SelectionResetsContext);
}

/**
 * Lets the dagboard clear the widget's selection with `reset` while the widget is drawn, as with a
 * chart's Reset zoom, for each of the `outputs` it sends the selection as; none when it has nothing
 * to clear. A selection the widget shows, such as a zoom or a table's highlighted cells, is cleared
 * this way, so that the widget stops showing it too.
 */
export function useSelectionReset(
  reset: (() => void) | undefined,
  outputs: readonly string[]
): void {
  const resets = useContext(SelectionResetsContext);
  const widget = useContext(ViewStateKeyContext);
  // The reset as the last render gave it, which the dagboard calls
  const latest = useRef(reset);
  latest.current = reset;
  const has = reset !== undefined;
  const names = outputs.join('\n');
  useEffect(() => {
    if (resets === undefined || widget === undefined || !has) return;
    const call = () => latest.current?.();
    const keys = names.split('\n').map((output) => selectionKey(widget, output));
    keys.forEach((key) => resets.set(key, call));
    return () => {
      keys.forEach((key) => {
        if (resets.get(key) === call) resets.delete(key);
      });
    };
  }, [resets, widget, has, names]);
}
