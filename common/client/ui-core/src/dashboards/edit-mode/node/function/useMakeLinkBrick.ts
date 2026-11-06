import { modals } from '@mantine/modals';
import { useNavigate } from '@tanstack/react-router';

import { leaveThen } from '../../../../core/hooks/useAppRouter.tsx';
import { useShellSlotsIfAny } from '../../../../core/layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../../../../core/tenant/TenantProvider.tsx';
import { setBrickDraft } from '../../../../functions/brick-draft.ts';
import { LINK_BRICK_TEMPLATE } from '../../../../functions/link-brick.ts';
import { newFunctionPage } from '../../../../functions/utils/fn-utils.ts';
import { closeNewWidgetModalForAnother } from '../useNewWidgetModal.tsx';

/**
 * Makes a Link Brick from the Link Brick picker, whose dialog closes: the edition's way,
 * such as the single-user app's Make dialog on Link Brick, which keeps the focus, or else
 * a new brick's page, started from the Link Brick template. The page asks first when the dagboard
 * has changes it hasn't saved, as leaving it always does, and the template goes only once the user
 * leaves, so Cancel leaves none for the next new brick.
 */
export function useMakeLinkBrick(): () => void {
  // ** global state ** //
  const { makeLinkBrick } = useShellSlotsIfAny();
  const scope = useScope();
  const navigate = useNavigate();

  return () => {
    if (makeLinkBrick) {
      closeNewWidgetModalForAnother();
      makeLinkBrick();
      return;
    }
    modals.closeAll();
    leaveThen(() => {
      setBrickDraft({ code: LINK_BRICK_TEMPLATE });
      void navigate({
        to: scope.links.function(newFunctionPage(scope)),
        ignoreBlocker: true,
      });
    });
  };
}
