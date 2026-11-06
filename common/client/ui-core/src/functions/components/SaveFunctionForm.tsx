import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { Group } from '@mantine/core';
import { modals } from '@mantine/modals';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { CANCEL_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { CommonForm } from '../../core/common/CommonForm/CommonForm.tsx';
import { useWherePicker } from '../../core/layouts/main-layout/save-pickers.ts';
import type { SavePicker } from '../../core/layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import { split } from '../../core/utils/string-utils.ts';

// Python's keywords, as `keyword.kwlist` lists them
const KEYWORDS = new Set(
  `False None True and as assert async await break class continue def del elif
  else except finally for from global if import in is lambda nonlocal not or
  pass raise return try while with yield`.split(/\s+/)
);

/**
 * Whether a brick's name is Python identifiers, in ASCII, joined by single dots, none of them a
 * keyword, such as `math.square` or `_helper`: a dot stands for a folder, as in a module's path.
 * The single-user monoserver's registry refuses other names.
 */
const isBrickName = (name: string) =>
  name
    .split('.')
    .every(
      (part) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(part) && !KEYWORDS.has(part)
    );

export default function SaveFunctionForm({
  name,
  org,
  bucket,
  environment,
  runtime,
  onSave,
  inPlace = false,
  own = false,
  exists,
}: {
  name: string;
  org: string;
  bucket: string;
  environment: string | null;
  /** The edition's field for the runtime, or none for an edition without one. */
  runtime: SavePicker | undefined;
  /** `replace`: the user chose to save over the brick with the name there. */
  onSave: (
    name: string,
    org: string,
    bucket: string,
    environment: string,
    replace: boolean
  ) => void;
  /** Saves it in its own bucket, without buckets to pick from: a source's brick stays in its source. */
  inPlace?: boolean;
  /**
   * Whether `name`, `org` and `bucket` are the brick's own, which a save under them saves in place.
   * A new brick has none, and a library brick's save makes a copy.
   */
  own?: boolean;
  /**
   * Whether the bucket has a brick with the name, which a save that makes a new brick asks first,
   * so as to replace none without asking. A check that fails leaves it to the save, which
   * replaces none either.
   */
  exists?: (org: string, bucket: string, name: string) => Promise<boolean>;
}) {
  // global vars
  const { rootOrg, privateBucket } = useScope();
  const where = useWherePicker();

  // local vars
  // Without the edition's field for where it's saved, a function is saved to the private bucket, or
  // in place
  const orgAndBucket =
    where || inPlace ? `${org}.${bucket}` : `${rootOrg}.${privateBucket}`;
  const initialValues: {
    name: string | null;
    bucket: string | null;
    environment: string | null;
  } = { name, bucket: orgAndBucket, environment };

  // local state
  const [values, setValues] = useState(initialValues);
  // While it asks whether the bucket has a brick with the name
  const [checking, setChecking] = useState(false);
  // The bucket and name that have a brick already, which Replace it saves over
  const [taken, setTaken] = useState<string>();
  const replacing =
    taken !== undefined && taken === `${values.bucket}/${values.name}`;

  const nameField = {
    type: 'str',
    container: 'scalar',
    name: 'name',
    label: t('Name'),
    required: true,
    isValid: (value: string | null) =>
      value
        ? !isBrickName(value)
          ? t("Name can only contain letters, numbers, underscores, and single periods between parts. A part can't start with a number or be a Python keyword such as class")
          : undefined
        : t('Name is required'),
  } as const;
  const bucketField =
    where &&
    ({
      type: 'groupedSelect',
      container: 'scalar',
      name: 'bucket',
      label: where.label,
      required: true,
      options: where.options,
      isValid: where.isValid,
    } as const);
  const environmentField =
    runtime &&
    ({
      type: 'groupedSelect',
      container: 'scalar',
      name: 'environment',
      label: runtime.label,
      required: true,
      options: runtime.options,
      isValid: runtime.isValid,
    } as const);

  const save = (
    { name, bucket: orgAndBucket, environment }: typeof values,
    replace: boolean
  ) => {
    const [org, bucket] = split(orgAndBucket!, '.', 2) as [string, string];
    onSave(name!, org, bucket, environment!, replace);
  };

  return (
    <CommonForm
      values={values}
      onDataChange={setValues}
      isDirty={JSON.stringify(values) !== JSON.stringify(initialValues)}
      isLoading={checking}
      data-tour="function-save"
      canSaveWhileClean
      message={
        replacing
          ? { warning: takenMessage(where, values.bucket!, values.name!) }
          : undefined
      }
      onSubmit={async (submitted) => {
        if (checking) return;
        const [to, toBucket] = split(submitted.bucket!, '.', 2) as [
          string,
          string,
        ];
        // A save that makes a new brick asks first where the bucket has one with its name
        const creates =
          !own || submitted.name !== name || to !== org || toBucket !== bucket;
        if (creates && exists !== undefined) {
          setChecking(true);
          const there = await exists(to, toBucket, submitted.name!).catch(
            () => false
          );
          setChecking(false);
          if (there) {
            setTaken(`${submitted.bucket}/${submitted.name}`);
            return;
          }
        }
        save(submitted, false);
      }}
      onCancel={() => modals.closeAll()}
      renderSubmitButton={
        replacing
          ? ({ SubmitButton, isValid }) => (
              <Group justify="flex-end">
                <CustomButton
                  color="gray"
                  leftSection={<CustomIcon icon={CANCEL_ICON} />}
                  variant="outline"
                  onClick={() => modals.closeAll()}
                >
                  {t('Cancel')}
                </CustomButton>
                <CustomButton
                  color="red"
                  variant="outline"
                  data-tour="function-save-replace-button"
                  disabled={!isValid}
                  onClick={() => save(values, true)}
                >
                  {t('Replace it')}
                </CustomButton>
                {SubmitButton}
              </Group>
            )
          : undefined
      }
      fields={[
        nameField,
        ...(bucketField ? [bucketField] : []),
        ...(environmentField ? [environmentField] : []),
      ]}
    />
  );
}

/**
 * What the form says where the bucket has a brick with the name: the bucket as the
 * edition's field for it names it, where it has one.
 */
function takenMessage(
  where: SavePicker | undefined,
  orgAndBucket: string,
  name: string
): string {
  const place = where?.options
    .flatMap((group) => group.items)
    .find((item) => item.value === orgAndBucket)?.label;
  return place === undefined
    ? t('A Logic Brick called {name} exists already.', { name })
    : t('{place} has a Logic Brick called {name} already.', { place, name });
}
