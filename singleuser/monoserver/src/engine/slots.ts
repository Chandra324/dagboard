// Slot values by name, converted from and to ValueMaps as dagger's pbValueMapToMap and
// pbMaptoValueMap do (dagengine/pbutils.go).

import { create } from '@bufbuild/protobuf';
import { ValueMapSchema, type Value, type ValueMap } from '@microquant/contracts/shared/wire_types';

export type Slots = Map<string, Value>;

// Undefined for a ValueMap without items, which is how one without items arrives in Go.
// Items without a value are dropped, and a repeated name keeps its last value.
export function toSlots(vm: ValueMap | undefined): Slots | undefined {
  if (vm === undefined || vm.items.length === 0) {
    return undefined;
  }
  const slots: Slots = new Map();
  for (const item of vm.items) {
    if (item.value !== undefined) {
      slots.set(item.name, item.value);
    }
  }
  return slots;
}

// Undefined for undefined slots. Values with no member set are dropped.
export function toValueMap(slots: Slots | undefined): ValueMap | undefined {
  if (slots === undefined) {
    return undefined;
  }
  const items = [...slots]
    .filter(([, value]) => value.union.case !== undefined)
    .map(([name, value]) => ({ name, value }));
  return create(ValueMapSchema, { items });
}
