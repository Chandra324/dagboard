import useAppRouter from '../../core/hooks/useAppRouter.tsx';
import { useHasUnsavedChanges } from '../edit-mode/UnsavedChanges.tsx';

// Navigating away while the dagboard has unsaved changes asks first, in edit mode as out of it,
// where they show as they will be saved
const DashboardRouterBlocker = () => {
  // ** global state ** //
  const hasChanges = useHasUnsavedChanges();

  useAppRouter(hasChanges);

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return null;
};
export default DashboardRouterBlocker;
