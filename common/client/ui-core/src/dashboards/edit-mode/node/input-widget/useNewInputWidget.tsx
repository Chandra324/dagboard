import { t } from '@microquant/model/core/i18n/locale';
import { useNewWidgetModal } from '../useNewWidgetModal.tsx';
import { InputWidgetSelection } from './Selection.tsx';

export const useNewInputWidget = () =>
  useNewWidgetModal({
    title: t('Input Brick Selection'),
    SelectionComponent: InputWidgetSelection,
    additionalProps: () => ({}),
  });
