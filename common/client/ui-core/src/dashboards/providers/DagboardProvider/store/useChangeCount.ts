import type { DashboardWrapper } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { WidgetRegistry } from '@microquant/model/dashboards/widgets/WidgetRegistry';
import { isEqual } from 'lodash-es';
import { useEffect, useMemo, useRef } from 'react';

import useLayoutStore from '../../../../core/hooks/useLayoutStore.ts';
import {
  changeableForm,
  formChanges,
  type ChangeableForm,
} from '../utils/dagboardChanges.ts';
import type { DagboardState } from '../utils/dagboard-state.ts';
import type { DagboardStore } from './dagboard-store.ts';

/**
 * Keeps the store's isDirty, and its count of the changes made in edit mode or to the dagboard's
 * settings: one for each render in which what Save would write changed, less what the user
 * doesn't change by editing, such as the inputs' values and the grid's own layout. The effect runs
 * after each render, as the count goes by renders.
 */
export function useChangeCount(
  store: DagboardStore,
  state: DagboardState,
  wrappedDagboard: DashboardWrapper,
  widgets: WidgetRegistry
) {
  // The dagboard's parts as the last change count saw them, and what Save would write of them
  const countedParts = useRef<DagboardState>(state);
  const savedForm = useMemo(
    () => changeableForm(wrappedDagboard, widgets),
    [wrappedDagboard, widgets]
  );
  const countedForm = useRef<ChangeableForm>(savedForm);

  useEffect(() => {
    const changed = Object.keys(wrappedDagboard).some(
      (k) =>
        countedParts.current[k as keyof DagboardState] !==
        state[k as keyof DagboardState]
    );
    // The dagboard's settings, which its settings dialog changes out of edit mode too
    const settingsChanged =
      countedParts.current.dashboard.settings !== state.dashboard.settings;
    countedParts.current = state;
    if (!changed) {
      return;
    }
    const form = changeableForm(state, widgets);
    const isDirty = formChanges(savedForm, form).length > 0;
    const counted = !isEqual(countedForm.current, form);
    countedForm.current = form;
    const editing = useLayoutStore.getState().dashboardEditMode !== undefined;
    store.setState((s) => {
      s.isDirty = isDirty;
      if (!isDirty) {
        s.changeCount = 0;
      } else if (counted && (editing || settingsChanged)) {
        s.changeCount += 1;
      }
    });
  }, [wrappedDagboard, savedForm, state, store, widgets]);
}
