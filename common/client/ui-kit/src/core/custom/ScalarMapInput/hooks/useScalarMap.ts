import { useCallback, useState } from 'react';
import { useDidUpdate } from '@mantine/hooks';
import type {
  EntryChangeProps,
  ParsedScalarMap,
} from '@microquant/model/core/custom/ScalarMapInput/ScalarMapInput.types';
import { parseAndValidateScalarMap } from '@microquant/model/core/custom/ScalarMapInput/utils/parse';
import { applyUniqueKeyErrors } from '@microquant/model/core/custom/ScalarMapInput/utils/validate';
import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import type {
  ScalarMap,
  ScalarMapEntry,
  ScalarMapValueType,
  ScalarMapValueTypes,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

export function useScalarMap({
  value: init,
  valueType,
  uniqueKeys = false,
  onCommit,
}: {
  value: ScalarMap;
  valueType: ScalarMapValueTypes;
  uniqueKeys?: boolean;
  onCommit: (clean: ScalarMap) => void;
}) {
  // parsed entries + errors
  const [entries, setEntries] = useState<ParsedScalarMap>(() => {
    let p = parseAndValidateScalarMap(init, valueType);

    if (uniqueKeys) p = applyUniqueKeyErrors(p);

    return p;
  });

  // re‑parse any time init/valueType/uniqueKeys changes
  useDidUpdate(() => {
    let p = parseAndValidateScalarMap(init, valueType);

    if (uniqueKeys) p = applyUniqueKeyErrors(p);

    setEntries(p);
  }, [init, valueType, uniqueKeys]);

  // handlers
  const onEntryChange = useCallback(
    ({ entryIdx, keyOrValue, newData }: EntryChangeProps) => {
      setEntries((prev) =>
        prev.map((ent, i) => {
          if (i !== entryIdx) {
            return ent;
          }

          return keyOrValue === 'key'
            ? {
                key: String(newData),
                value: ent.value,
                keyError: undefined,
              }
            : {
                key: ent.key,
                value: newData,
                valueError: undefined,
              };
        })
      );
    },
    []
  );

  const onAdd = useCallback(() => {
    setEntries((prev) => [
      ...prev,
      {
        key: '',
        value: generateDefault(valueType, 'scalar') as ScalarMapValueType,
      },
    ]);
  }, [valueType]);

  const onRemove = useCallback((idx: number) => {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const commit = useCallback(() => {
    const clean: ScalarMap = entries.map(
      ({ key, value }) => [key, value] as ScalarMapEntry
    );
    onCommit(clean);
  }, [entries, onCommit]);

  return {
    entries,
    onEntryChange,
    onAdd,
    onRemove,
    commit,
  };
}
