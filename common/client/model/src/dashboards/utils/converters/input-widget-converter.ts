import type { InputWidgetJson } from '@microquant/contracts/shared/dagboard';

import type { InputWidgetNode } from '../../types/DashboardWrapper.ts';
import type { WidgetRegistry } from '../../widgets/WidgetRegistry.ts';
import { toWidget } from './widget-converter.ts';

export function toInputWidget(
  id: number,
  inputWidget: InputWidgetNode,
  registry: WidgetRegistry
): InputWidgetJson {
  return { widget: toWidget(id, inputWidget, registry) };
}
