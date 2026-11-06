import { t } from '@microquant/model/core/i18n/locale';
import {
  BRICK_KINDS,
  type BrickKind,
} from '../../../../functions/utils/fn-utils.ts';
import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { useNewWidgetModal } from '../useNewWidgetModal.tsx';
import { FunctionSelection } from './Selection.tsx';
import { useMakeLinkBrick } from './useMakeLinkBrick.ts';

/**
 * Opens the brick picker of `kind`: the + menu's Logic Brick, or its Link Brick, for the
 * dagboard's bucket, whose source's bricks it lists.
 */
export const useNewFunctionWidget = (kind: BrickKind = 'logic') => {
  const makeLinkBrick = useMakeLinkBrick();
  const bucket = useDagboardContext((s) => s.dashboard.bucket);
  return useNewWidgetModal({
    title: t('Select {brick}', { brick: BRICK_KINDS[kind].name }),
    SelectionComponent: FunctionSelection,
    additionalProps: () => ({
      kind,
      onMake: kind === 'link' ? makeLinkBrick : undefined,
      bucket,
    }),
  });
};
