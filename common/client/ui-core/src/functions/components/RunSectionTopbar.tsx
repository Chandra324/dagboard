import { t } from '@microquant/model/core/i18n/locale';
import { ActionIcon, Card, Group, Tooltip } from '@mantine/core';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { CommonUtilityButton } from '@microquant/ui-kit/core/common/CommonUtilityButton.tsx';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import { CustomGroup } from '@microquant/ui-kit/core/custom/CustomGroup.tsx';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { CANCEL_ICON, cv } from '@microquant/ui-kit/core/utils/constants.ts';

import type { DisabledButtonState } from '../utils/disabled-buttons-util.ts';
import { DisabledReasons } from './DisabledReasons.tsx';

interface RunSectionTopbarProps {
  /** run props */
  namedValues: NamedVariable[];
  runBtnState: DisabledButtonState;
  handleRun: (values: NamedVariable[]) => void;
  handleAbort: () => void;
  isComputing: boolean;

  /** save props: no Save on a pinned git brick's page, which saves nothing */
  fnId: string;
  isSaving: boolean;
  saveBtnState?: DisabledButtonState;
  handleSave: () => void;

  /** delete props */
  isDeleting: boolean;
  deleteBtnState: DisabledButtonState;
  handleDelete: () => void;

  /** share props: the edition's share tab for the brick, where it has one and it's saved */
  handleShare?: () => void;
}

export const RunSectionTopbar = ({
  namedValues,
  runBtnState,
  handleRun,
  handleAbort,
  isComputing,
  fnId,
  isSaving,
  saveBtnState,
  handleSave,
  isDeleting,
  deleteBtnState,
  handleDelete,
  handleShare,
}: RunSectionTopbarProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return (
    <Card radius="md" withBorder p={0} mb="md">
      <CustomGroup justify="space-between" wrap="nowrap">
        <Tooltip
          label={
            isComputing ? (
              t('Stop computation')
            ) : runBtnState.reasons.length > 0 ? (
              <DisabledReasons reasons={runBtnState.reasons} />
            ) : (
              t('Run')
            )
          }
        >
          <CustomButton
            miw="fit-content"
            m="-1px"
            h={34}
            data-tour="function-run"
            onClick={() =>
              isComputing ? handleAbort() : handleRun(namedValues)
            }
            // Stop stops a run whatever Run's reasons, such as code being checked or with an error
            disabled={!isComputing && runBtnState.isDisabled}
            leftIcon={
              <CustomIconWrapper
                icon={isComputing ? CANCEL_ICON : 'tabler:player-play'}
              />
            }
          >
            {isComputing ? t('Stop') : t('Run')}
          </CustomButton>
        </Tooltip>

        <Group wrap="nowrap">
          {/* Its icon alone, so that Save and Delete keep their labels in the narrow bar */}
          {handleShare && (
            <Tooltip label={t('Share')}>
              <ActionIcon
                variant="filled"
                color={cv.primary}
                size={34}
                m="-1px"
                aria-label={t('Share')}
                data-tour="function-share"
                onClick={handleShare}
              >
                <CustomIconWrapper icon="tabler:share" />
              </ActionIcon>
            </Tooltip>
          )}

          {saveBtnState && (
            <Tooltip
              label={
                saveBtnState.reasons.length > 0 ? (
                  <DisabledReasons reasons={saveBtnState.reasons} />
                ) : (
                  t('Save')
                )
              }
            >
              <CommonUtilityButton
                disabled={saveBtnState.isDisabled}
                type="save"
                handlerProps={{
                  onSave: handleSave,
                }}
                onlyIconWhenExtraSmall={false}
                loading={isSaving}
                data-tour="function-save"
                miw="fit-content"
                m="-1px"
                h={34}
              />
            </Tooltip>
          )}

          <Tooltip
            disabled={deleteBtnState.reasons.length === 0}
            label={<DisabledReasons reasons={deleteBtnState.reasons} />}
          >
            <CommonUtilityButton
              disabled={deleteBtnState.isDisabled}
              type="delete"
              handlerProps={{
                itemLabel: fnId,
                itemType: 'function',
                onDelete: handleDelete,
              }}
              loading={isDeleting}
              onlyIconWhenExtraSmall={false}
              miw="fit-content"
              m="-1px"
              h={34}
            />
          </Tooltip>
        </Group>
      </CustomGroup>
    </Card>
  );
};
