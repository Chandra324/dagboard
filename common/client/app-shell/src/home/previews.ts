// The dagboards' pictures. When a dagboard is saved after a compute, the app keeps a picture
// of its first chart in the workspace (Snapshots.keepPreview), drawn by dagboardPreview (preview.ts)
// from the values the compute gave its widgets, and its card on the home shows it.
// The ports are wrapped, so the dagboard page needs nothing of it: the computes' answers are
// watched, and a save of a dagboard whose DAG they computed draws its picture from them. A compute
// of another DAG starts over, so a save never draws from another dagboard's values. A picture that
// can't be drawn or kept is left out, and the card shows the dagboard's icon.
import type { Backend, DagboardRef, Snapshots } from '@microquant/api-core';
import type { DAGJson, NodeJson, NodeResultsJson } from '@microquant/contracts/shared/dag';
import { dagboardPreview } from '../preview.ts';
import { queryOptions } from '@tanstack/react-query';

/** What the computes of one DAG gave its widgets. */
interface Computed {
  /** The nodes computed, each as what makes it that node. */
  nodes: Map<number, string>;
  /** The widgets' latest results, with the inputs they were given. */
  widgets: Map<number, NodeResultsJson>;
}

const WIDGET = 'widget';

const byKey = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0);

// JSON with each object's fields in order, so a value reads the same whatever order it was built in
const canonical = (value: unknown) =>
  JSON.stringify(value, (_key, it: unknown) =>
    it !== null && typeof it === 'object' && !Array.isArray(it) ? Object.fromEntries(Object.entries(it).sort(byKey)) : it,
  );

// What makes a node that node, alike in a compute's DAG, where an input with no fixture may have a
// null one, and in a saved dagboard's, which spells it out with more fields: a brick, with its fixed
// inputs, or a widget
function identity({ function: brick, widget }: NodeJson): string {
  if (brick !== undefined) {
    const fixed = (brick.inputs ?? []).filter(({ spec }) => spec?.fixture != null).map(({ name = '', spec }): [string, unknown] => [name, spec!.fixture]);
    return canonical([brick.functionId, fixed.sort(byKey)]);
  }
  return widget !== undefined ? WIDGET : '';
}

const nodesOf = (dag: DAGJson | undefined): [number, string][] => Object.entries(dag?.nodes ?? {}).map(([id, node]) => [Number(id), identity(node)]);

// Whether `nodes` are those `computed` has, where it has them
const agrees = (computed: Computed, nodes: [number, string][]) => nodes.every(([id, it]) => (computed.nodes.get(id) ?? it) === it);

/** The backend, whose saves keep the dagboards' pictures. A backend without snapshots keeps none. */
export function withPreviews<B extends Backend>(backend: B): B {
  const { dagCompute, dagboardRepository, snapshots } = backend;
  if (snapshots === undefined) {
    return backend;
  }
  let computed: Computed | undefined;

  // Follows a compute of `dag`, and gives what notes each node's results as they come
  const follow = (dag: DAGJson | undefined) => {
    const nodes = nodesOf(dag);
    if (computed === undefined || !agrees(computed, nodes)) {
      computed = { nodes: new Map(), widgets: new Map() };
    }
    const into = computed;
    nodes.forEach(([id, it]) => into.nodes.set(id, it));
    return (results: NodeResultsJson | undefined) => {
      if (results?.id !== undefined && results.inputs !== undefined && into.nodes.get(results.id) === WIDGET) {
        into.widgets.set(results.id, results);
      }
    };
  };

  return {
    ...backend,
    dagCompute: {
      ...dagCompute,
      compute: async (req) => {
        const note = follow(req.dag);
        const answer = await dagCompute.compute(req);
        answer.results?.forEach(note);
        return answer;
      },
      computeStream: (req, signal) => {
        const note = follow(req.dag);
        const stream = dagCompute.computeStream(req, signal);
        return {
          async *[Symbol.asyncIterator]() {
            for await (const item of stream) {
              note(item.results);
              yield item;
            }
          },
        };
      },
    },
    dagboardRepository: {
      ...dagboardRepository,
      // The save's options, such as one that mustn't replace a dagboard there, go with it, and it
      // answers the version saved, which the page's next save checks the stored one against
      put: async (ref, dagboard, searchMetadata, ...options) => {
        const saved = await dagboardRepository.put(ref, dagboard, searchMetadata, ...options);
        const from = computed;
        if (from === undefined || from.widgets.size === 0 || !agrees(from, nodesOf(dagboard.dag))) {
          return saved;
        }
        try {
          const preview = dagboardPreview(dagboard, { results: [...from.widgets.values()] });
          if (preview !== undefined) {
            await snapshots.keepPreview(ref, preview.svg);
          }
        } catch (err) {
          console.error("Error keeping the dagboard's picture", err);
        }
        return saved;
      },
    },
  };
}

/**
 * The dagboard's picture, or null when it has none. A read that fails counts as none. It's read
 * again each time a card shows it, since a save on another page may have kept a new one, and an
 * import refreshes it (ui-core's refreshImported).
 */
export const dagboardPreviewQueryOptions = (snapshots: Snapshots | undefined, { org, bucket, id }: DagboardRef) =>
  queryOptions({
    queryKey: ['dashboard-preview', org, bucket, id],
    queryFn: (): Promise<string | null> =>
      snapshots!.preview({ org, bucket, id }).catch((err: unknown) => {
        console.error("Error reading the dagboard's picture", err);
        return null;
      }),
    enabled: snapshots !== undefined,
    staleTime: 0,
  });

/** An SVG as an image's source. */
export const svgSource = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
