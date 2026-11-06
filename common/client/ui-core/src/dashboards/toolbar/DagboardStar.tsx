// The open dagboard's star, in a module of its own: it reads the dagboard's provider, which the
// sidebar's and the home's stars (FavoriteStar.tsx) don't need. Kept apart, the app's first load,
// whose sidebar and home show stars, doesn't bring in the provider and what it imports.
import { useUserSettings } from '../../core/user-settings/hooks/useUserSettings.ts';
import {
  favoriteDashboardKey,
  useUserSettingsMutations,
} from '../../core/user-settings/hooks/useUserSettingsSaver.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { FavoriteStar } from './FavoriteStar.tsx';

/**
 * The open dagboard's star, beside its name in the toolbar's breadcrumb, which the user
 * settings keep, as the list's and the home's stars do.
 */
export function DagboardStar() {
  // ** global state ** //
  const org = useDagboardContext((s) => s.dashboard.org);
  const bucket = useDagboardContext((s) => s.dashboard.bucket);
  const dashboardId = useDagboardContext((s) => s.dashboard.id);
  const key = favoriteDashboardKey(org, bucket, dashboardId);
  const { data: favorite = false } = useUserSettings((s) =>
    s.favoriteDashboards.includes(key)
  );
  const { toggleFavoriteDashboard } = useUserSettingsMutations();

  return (
    <FavoriteStar
      favorite={favorite}
      size="md"
      tourId="dagboard-toolbar-star"
      onClick={() => void toggleFavoriteDashboard(org, dashboardId, bucket)}
    />
  );
}
