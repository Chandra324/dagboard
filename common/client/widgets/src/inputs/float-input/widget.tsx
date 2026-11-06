import { useDebouncedCallback } from "@mantine/hooks";
import CustomTextInput from "@microquant/ui-kit/core/custom/CustomTextInput.tsx";
import { COMMON_DEBOUNCE } from "@microquant/ui-kit/core/utils/constants.ts";
import type { KeyboardEvent } from "react";

import {
  isNumberTyping,
  numberText,
  stepNumber,
  typedNumber,
  useTypedNumber,
} from "@microquant/ui-kit/core/utils/typed-number.ts";
import type { FloatInputWidgetProps } from "./config.ts";

const STEP = 0.1;

export default function FloatInputWidget({
  label,
  outputs,
  disabled,
  required,
  onWidgetUpdate,
}: FloatInputWidgetProps) {
  const num = outputs[""];

  // what the input shows: a number, or the text of one being typed, such as `-.` or `1e-`.
  // A text input, not a number input, so `1e-5` reads as 0.00001 and isn't rounded. It takes and
  // shows the chosen formats' decimal separator, such as the `,` of `1,5` in German
  const [localValue, setLocalValue] = useTypedNumber(
    num == null || Number.isNaN(num) ? "" : num,
  );

  const debouncedUpdate = useDebouncedCallback((newNum: number) => {
    const prevNum = outputs[""];

    const bothNaN = Number.isNaN(newNum) && Number.isNaN(prevNum);

    const changed = newNum !== prevNum && !bothNaN;

    if (changed) {
      onWidgetUpdate?.({ ...outputs, "": newNum });
    }
  }, COMMON_DEBOUNCE);

  const handleChange = (newValue: number | string) => {
    setLocalValue(newValue);
    const typed = typedNumber(newValue);
    // a partial number sends nothing, so the bricks never compute on NaN, and an update still
    // waiting is dropped, so it doesn't write over what the user is typing
    if (typed === undefined) {
      debouncedUpdate.cancel();
      return;
    }
    // an emptied input sends NaN, as it always has
    debouncedUpdate(typed === "" ? NaN : typed);
  };

  // a partial number left in the input goes back to the dagboard's value
  const handleBlur = () => {
    if (typedNumber(localValue) === undefined) {
      debouncedUpdate.cancel();
      setLocalValue(num == null || Number.isNaN(num) ? "" : num);
    }
  };

  // the arrow keys step the number, as they did in the number input
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    handleChange(stepNumber(localValue, e.key === "ArrowUp" ? STEP : -STEP));
  };

  return (
    <CustomTextInput
      data-tour={`float-input-widget-${label}`}
      label={label}
      value={numberText(localValue)}
      onChange={(e) => {
        const text = e.currentTarget.value;
        // only what can start a number goes in, as the number input let in only digits
        if (isNumberTyping(text)) handleChange(text);
      }}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      required={required}
      withAsterisk={required}
      inputMode="decimal"
      autoComplete="off"
      rightSection=" "
    />
  );
}
