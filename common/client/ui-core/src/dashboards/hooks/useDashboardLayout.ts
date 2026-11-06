import { useLocalStorage } from '@mantine/hooks';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { searchChange } from '../../core/utils/search-change.ts';
import type { Size } from '../gridstack/gridsize-util.ts';

export default function useDashboardLayout() {
  const { layout } = useSearch({
    strict: false,
  });

  const navigate = useNavigate({});

  const [localStorageLayout, setLocalStorageLayout] = useLocalStorage<Size>({
    key: 'selectedDashboardLayout',
    defaultValue: 'xl',
    getInitialValueInEffect: false,
  });

  const setLocalStorageAndURL: (val: Size) => void = (val) => {
    setLocalStorageLayout(val);
    if (layout !== val) {
      // Only the layout changes: a link's forcedTheme or subdag stays
      navigate(searchChange({ layout: val }, { replace: true }));
    }
  };

  return [localStorageLayout, setLocalStorageAndURL] as const;
}
