import { useRef, useState } from 'react';
import type { FormVariable } from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import type {
  CommonFormProps,
  Prettify,
  ValuesFromFields,
} from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import { isEqual } from 'lodash-es';

import { CommonForm } from './CommonForm.tsx';

interface UncontrolledCommonFormProps<F extends readonly FormVariable[]>
  extends Omit<CommonFormProps<F>, 'values' | 'onDataChange' | 'isDirty'> {
  /** Initial values for each field, keyed by name */
  initialValues: Prettify<ValuesFromFields<F>>;
}

/**
 * UncontrolledCommonForm wraps CommonForm by managing its own internal values state.
 * Props are identical to CommonFormProps, except:
 *  - No `values` or `onDataChange` or `isDirty
 *  - Instead, `initialValues` is provided once.
 */
export const UncontrolledCommonForm = <F extends readonly FormVariable[]>({
  initialValues,
  ...rest
}: UncontrolledCommonFormProps<F>) => (
  <UncontrolledCommonFormContents
    // key the form to reset it when initialValues change
    key={JSON.stringify(initialValues)}
    initialValues={initialValues}
    {...rest}
  />
);

function UncontrolledCommonFormContents<F extends readonly FormVariable[]>({
  initialValues,
  ...rest
}: UncontrolledCommonFormProps<F>) {
  const [values, setValues] = useState<Prettify<ValuesFromFields<F>>>(
    initialValues || ({} as Prettify<ValuesFromFields<F>>)
  );

  const initialValuesRef = useRef<Prettify<ValuesFromFields<F>>>(
    initialValues || ({} as Prettify<ValuesFromFields<F>>)
  );

  const isDirty = !isEqual(initialValuesRef.current, values);

  return (
    <CommonForm
      isDirty={isDirty}
      values={values}
      onDataChange={setValues}
      {...rest}
    />
  );
}
