import { lazy } from 'react';
import { formatProblems } from '@microquant/contracts/json-schema';
import {
  manifestProblems,
  type WidgetPackage,
} from '@microquant/contracts/widgets';
import type {
  WidgetConfig,
  WidgetProps,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

import type { AppWidget } from '../widgetRegistry.ts';
import { WidgetFrame } from './WidgetFrame.tsx';

/**
 * The widget the app draws for an outside widget package: its manifest's widget as its
 * config, drawn in a sandboxed frame. A registry gives it beside the default widgets. It throws when
 * the package's manifest isn't valid, or its stylesheet's text is missing.
 */
export function framedWidget(pkg: WidgetPackage): AppWidget {
  const problems = formatProblems(manifestProblems(pkg.manifest));
  if (problems.length > 0) {
    throw new Error(
      `${pkg.manifest?.name ?? 'The package'} isn't a valid widget package: ${problems.join('; ')}`
    );
  }
  if (
    (pkg.manifest.stylesheet === undefined) !==
    (pkg.stylesheet === undefined)
  ) {
    throw new Error(
      `${pkg.manifest.name}'s stylesheet and its manifest's don't agree`
    );
  }
  // A valid manifest's widget is a config as data, the form the default widgets' configs have
  const config = pkg.manifest.widget as unknown as WidgetConfig;
  function FramedWidget(props: WidgetProps<WidgetConfig>) {
    return <WidgetFrame {...props} pkg={pkg} config={config} />;
  }
  return {
    config,
    Component: lazy(() => Promise.resolve({ default: FramedWidget })),
  };
}
