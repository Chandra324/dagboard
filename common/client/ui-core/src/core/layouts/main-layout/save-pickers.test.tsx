// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Scope } from '../../tenant/scope.ts';
import { TenantProvider } from '../../tenant/TenantProvider.tsx';
import { useWherePicker } from './save-pickers.ts';
import {
  ShellSlotsProvider,
  type SavePicker,
  type ShellSlots,
} from './ShellSlots.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// A scope with no orgs, as the single-user edition provides it
const NO_ORGS: Scope = {
  org: 'local',
  rootOrg: 'local',
  privateBucket: 'mine',
  links: {
    home: () => '/',
    dashboards: () => '/dashboards',
    dashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    storedDashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    function: (fnInfo) => `/functions/${fnInfo.bucket}/${fnInfo.name}`,
    pagePath: (pathname) => pathname,
  },
};

let container: HTMLDivElement;
let root: Root;
let where: SavePicker | undefined;

function Probe() {
  where = useWherePicker();
  return null;
}

function render(slots: ShellSlots) {
  act(() =>
    root.render(
      <TenantProvider scope={NO_ORGS}>
        <ShellSlotsProvider slots={slots}>
          <Probe />
        </ShellSlotsProvider>
      </TenantProvider>
    )
  );
}

beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
});

describe("the save forms' field for where it's saved", () => {
  it('is none when the edition supplies none, so the forms save to the private bucket', () => {
    render({});
    expect(where).toBeUndefined();

    render({ savePickers: {} });
    expect(where).toBeUndefined();
  });

  it("is the edition's when it supplies one", () => {
    const editionWhere: SavePicker = {
      label: 'Bucket',
      options: [
        { group: 'team', items: [{ label: 'shared', value: 'team.shared' }] },
      ],
    };

    render({ savePickers: { useWhere: () => editionWhere } });

    expect(where).toBe(editionWhere);
  });
});
