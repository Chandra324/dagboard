import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';

export interface FixtureEntry {
  hash: string; // deterministic hash of values
  functionId: string;
  timestamp: number; // last‑touched unix ms
  values: NamedVariable[];
}
