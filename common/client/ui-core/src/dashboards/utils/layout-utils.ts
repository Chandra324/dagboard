import type {
  Layout,
  ScreenLayout,
} from '@microquant/model/dashboards/types/DashboardWrapper';

export function commonLayout(layout: Layout): ScreenLayout {
  return {
    xs: layout,
    sm: layout,
    md: layout,
    lg: layout,
    xl: layout,
    report: layout,
  };
}
