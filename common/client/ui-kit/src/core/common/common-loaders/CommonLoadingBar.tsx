import { t } from '@microquant/model/core/i18n/locale';
import { Collapse, Progress } from '@mantine/core';

export const CommonLoadingBar = ({
  isLoading,
  position = 'fixed',
  location = 'top',
  size = 'sm',
}: {
  isLoading: boolean;
  position?: 'fixed' | 'absolute' | 'relative';
  location?: 'top' | 'bottom';
  size?: 'xs' | 'sm';
}) => {
  return (
    <Collapse
      expanded={isLoading}
      sx={{
        position,
        width: '100%',
        top:
          location === 'bottom'
            ? undefined
            : position === 'fixed'
              ? 'var(--app-shell-header-height, 0rem)'
              : position === 'absolute'
                ? 0
                : undefined,
        left: position === 'relative' ? undefined : 0,
        right: position === 'relative' ? undefined : 0,
        bottom:
          location === 'top'
            ? undefined
            : position === 'fixed'
              ? 'var(--app-shell-footer-height, 0rem)'
              : position === 'absolute'
                ? 0
                : undefined,
      }}
    >
      <Progress
        animated
        aria-busy="true"
        aria-label={t('Loading')}
        radius={0}
        value={100}
        size={size}
        sx={{ zIndex: 200 }}
      />
    </Collapse>
  );
};
