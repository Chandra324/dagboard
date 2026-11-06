import type { JSX } from 'react';
import type {
  WidgetConfig,
  WidgetProps,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { WidgetEntry } from '@microquant/model/dashboards/widgets/WidgetRegistry';

/** A widget's settings, inputs or outputs, by name. */
type SlotValues = Record<string, unknown>;

/**
 * The props the app gives a widget's component, whichever widget it is, with the values it holds
 * for the widget's settings and slots. A widget's component takes its own config's props,
 * WidgetProps<typeof config>, whose update accepts only that config's outputs; the update is
 * declared as a method, whose parameter is compared both ways, so that those props are of this
 * type too.
 */
interface AnyWidgetProps
  extends Pick<WidgetProps<WidgetConfig>, 'label' | 'disabled' | 'required'> {
  settings: SlotValues;
  inputs: SlotValues;
  outputs: SlotValues;
  onWidgetUpdate(outputs: SlotValues): void;
}

/**
 * A widget's component, which draws it from its config's slots and settings. It's declared as a
 * method, so that a component that takes its own config's props is one: the app builds its props
 * from that config.
 */
export type WidgetComponentType = {
  draw(widgetProps: AnyWidgetProps): JSX.Element | null;
}['draw'];

/**
 * A widget as its folder exports it: its config, and its component, which `load` imports from its own chunk when the
 * widget is first drawn.
 */
export interface WidgetModule extends WidgetEntry {
  load: () => Promise<{ default: WidgetComponentType }>;
}
