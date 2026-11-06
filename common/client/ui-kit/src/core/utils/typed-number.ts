import { numberSeparators } from "@microquant/model/core/i18n/locale";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

// a number written out: digits with an optional decimal point, and an optional exponent,
// such as `-0.5`, `1.` or `1e-5`
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
// what a person may have typed on the way to a number, such as `-`, `.`, `1e` or `1e-`
const NUMBER_TYPING = /^[+-]?(\d*\.?\d*|(\d+\.?\d*|\.\d+)e[+-]?\d*)$/i;

/**
 * The chosen formats' decimal separator, such as `,` in German, or undefined where it's `.`, as
 * in English's formats.
 */
function decimalSeparator(): string | undefined {
  const decimal = numberSeparators()?.decimal;
  return decimal === undefined || decimal === "." ? undefined : decimal;
}

/**
 * Text as JavaScript reads a number: the chosen formats' decimal separator, such as the `,` of
 * `1,5` in German, as a point. A point still reads as one, so `1.5` is 1.5 in any formats.
 */
function withPoint(text: string): string {
  const decimal = decimalSeparator();
  return decimal === undefined ? text : text.replace(decimal, ".");
}

/**
 * A number as a number input shows it, with the chosen formats' decimal separator, such as
 * `1,5` in German; text being typed stays as it is.
 */
export function numberText(value: number | string): string {
  const decimal = decimalSeparator();
  return typeof value === "number" && decimal !== undefined
    ? String(value).replace(".", decimal)
    : String(value);
}

/**
 * Reads what a number input holds while the user types: the number, `''` when the input is empty,
 * or `undefined` when the text isn't a number yet, such as `-`, `.` or `-.` on the way to `-0.5`,
 * or `1e-` on the way to `1e-5`.
 * Mantine's NumberInput passes a number, or the text when it can't or shouldn't read it as one.
 * The chosen formats' decimal separator reads as a point, so `1,5` is 1.5 in German.
 */
export function typedNumber(value: number | string): number | "" | undefined {
  if (typeof value === "number") return Number.isNaN(value) ? undefined : value;
  const text = withPoint(value.trim());
  if (text === "") return "";
  if (!NUMBER.test(text)) return undefined;
  const num = Number(text);
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Whether `text` is a number, or the start of one, as a person types it, with a point or the
 * chosen formats' decimal separator.
 */
export function isNumberTyping(text: string): boolean {
  return NUMBER_TYPING.test(withPoint(text.trim()));
}

/**
 * The number an input holds moved by `step`, without the float noise of adding the two, such as
 * 0.30000000000000004 for 0.2 + 0.1. An input without a number starts at 0.
 */
export function stepNumber(value: number | string, step: number): number {
  const num = typedNumber(value);
  if (num === undefined || num === "") return 0;
  const factor = 10 ** Math.max(decimalPlaces(num), decimalPlaces(step));
  const stepped =
    (Math.round(num * factor) + Math.round(step * factor)) / factor;
  return Number.isFinite(stepped) ? stepped : num + step;
}

/** How many digits a number has after its decimal point, such as 13 for 1e-13. */
function decimalPlaces(num: number): number {
  const [, decimals = "", exponent = "0"] =
    /(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(num)) ?? [];
  return Math.max(0, decimals.length - Number(exponent));
}

/**
 * Holds what a number input shows, a number or the text of one being typed, and follows `value`
 * when it changes, unless the text already reads as that value: so `1.` or `0.50` stays as typed
 * once the debounced update comes back as `1` or `0.5`.
 */
export function useTypedNumber(
  value: number | "",
): [number | string, Dispatch<SetStateAction<number | string>>] {
  const [text, setText] = useState<number | string>(value);
  useEffect(() => {
    setText((current) => (typedNumber(current) === value ? current : value));
  }, [value]);
  return [text, setText];
}
