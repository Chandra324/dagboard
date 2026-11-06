import { useShellSlots, type SavePicker } from './ShellSlots.tsx';

/** No such field: the save forms save to the scope's private bucket, or in place. */
const useNoPicker = (): SavePicker | undefined => undefined;

/** The edition's field of the save forms for where a dagboard or a brick is saved, or none. */
export function useWherePicker(): SavePicker | undefined {
  const { savePickers: { useWhere = useNoPicker } = {} } = useShellSlots();
  return useWhere();
}
