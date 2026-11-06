import { useDebouncedCallback } from '@mantine/hooks';
import CustomNumberInput from '@microquant/ui-kit/core/custom/CustomNumberInput.tsx';
import { COMMON_DEBOUNCE } from '@microquant/ui-kit/core/utils/constants.ts';

import {
  typedNumber,
  useTypedNumber,
} from '@microquant/ui-kit/core/utils/typed-number.ts';
import type { IntInputWidgetProps } from './config.ts';

const DEFAULT_VALUE = 0;

export default function IntegerInputWidget({
  label,
  outputs,
  disabled,
  required,
  onWidgetUpdate,
}: IntInputWidgetProps) {
  const num = outputs[''];

  // what the input shows: a number, or the text of one being typed, such as `-`
  const [localValue, setLocalValue] = useTypedNumber(num ?? DEFAULT_VALUE);

  const debouncedUpdate = useDebouncedCallback((val: number) => {
    onWidgetUpdate?.({ ...outputs, '': val });
  }, COMMON_DEBOUNCE);

  const handleChange = (newVal: number | string) => {
    const typed = typedNumber(newVal);
    if (typed === undefined) {
      // a partial number sends nothing, so the dagboard never gets NaN, and an update still
      // waiting is dropped, so it doesn't write over what the user is typing
      setLocalValue(newVal);
      debouncedUpdate.cancel();
      return;
    }
    const newNum = typed === '' ? DEFAULT_VALUE : typed;
    setLocalValue(newNum);
    debouncedUpdate(newNum);
  };

  // a partial number left in the input goes back to the dagboard's value
  const handleBlur = () => {
    if (typedNumber(localValue) === undefined) {
      // the input clears a partial number as it blurs, which mustn't send
      debouncedUpdate.cancel();
      setLocalValue(num ?? DEFAULT_VALUE);
    }
  };

  return (
    <CustomNumberInput
      allowDecimal={false}
      label={label}
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      disabled={disabled}
      required={required}
      stepHoldDelay={500}
      stepHoldInterval={50}
    />
  );
}
