import { useRef } from 'react';
import { Button, FileButton } from '@mantine/core';

/** A button that picks files, and can pick the same ones again. */
export function FilePicker({
  label,
  accept,
  multiple,
  disabled,
  onPick,
}: {
  label: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onPick: (files: File[]) => void;
}) {
  const resetRef = useRef<(() => void) | null>(null);
  const picked = (files: File | File[] | null) => {
    onPick(files === null ? [] : Array.isArray(files) ? files : [files]);
    resetRef.current?.();
  };
  const button = (props: { onClick: () => void }) => (
    <Button {...props} variant="default" size="xs" disabled={disabled}>
      {label}
    </Button>
  );
  return multiple ? (
    <FileButton
      multiple
      accept={accept}
      resetRef={resetRef}
      disabled={disabled}
      onChange={picked}
    >
      {button}
    </FileButton>
  ) : (
    <FileButton
      accept={accept}
      resetRef={resetRef}
      disabled={disabled}
      onChange={picked}
    >
      {button}
    </FileButton>
  );
}
