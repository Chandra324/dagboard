import { Suspense, useEffect, type ComponentProps } from 'react';

import { lazyPart } from '../../core/common/lazy-part.tsx';

import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import type DashboardGraph from './DashboardGraph.tsx';
import GraphSkeleton from './GraphSkeleton.tsx';

// The graph's code, on our own view, in a chunk of its own, fetched once, or again
// after a failure
let loading: Promise<typeof import('./DashboardGraph.tsx')> | undefined;

/**
 * Fetches the graph's code, so that Graph and Edit have nothing left to download: as the pointer or
 * the focus reaches the toolbar's buttons, and once the dagboard has computed and the page is idle
 */
export function preloadGraph() {
  loading ??= import('./DashboardGraph.tsx').catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

// Says so in its place where its code didn't download
const Graph = lazyPart(preloadGraph);

/** The graph, with its placeholder while its code loads */
export default function LazyDashboardGraph(
  props: ComponentProps<typeof DashboardGraph>
) {
  return (
    <Suspense fallback={<GraphSkeleton compact={props.compact} />}>
      <Graph {...props} />
    </Suspense>
  );
}

/** Fetches the graph's code once the dagboard has computed, as the page is idle */
export function PreloadGraphWhenIdle() {
  // ** global state ** //
  const computed = useDagboardContext((s) => s.computeStatus === 'computed');

  // ** effects ** //
  useEffect(() => {
    if (!computed) {
      return;
    }
    // Safari has no requestIdleCallback
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(() => void preloadGraph().catch(() => {}));
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(() => void preloadGraph().catch(() => {}), 1_000);
    return () => clearTimeout(id);
  }, [computed]);

  return null;
}
