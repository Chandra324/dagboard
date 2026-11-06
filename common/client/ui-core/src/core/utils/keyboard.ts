import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

/**
 * Whether a keydown is an Enter that submits the field, and not the Enter that confirms the word an
 * input method (Japanese, Chinese, Korean) is composing.
 * Safari sends that Enter after the composition ends, so its key code 229 marks it too.
 */
export function isSubmitEnter(
  event: KeyboardEvent | ReactKeyboardEvent
): boolean {
  const native = 'nativeEvent' in event ? event.nativeEvent : event;
  return event.key === 'Enter' && !native.isComposing && native.keyCode !== 229;
}
