// The button of Restore from a backup that picks a .zip.
import { useRef } from 'react';
import { Button, FileButton } from '@mantine/core';

/** A button that picks one .zip, and can pick the same file again. */
export function BundlePicker({
  label,
  onPick,
  primary,
  disabled,
}: {
  label: string;
  onPick: (file: File | null) => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const resetRef = useRef<(() => void) | null>(null);
  return (
    <FileButton
      accept=".zip,application/zip"
      resetRef={resetRef}
      disabled={disabled}
      onChange={(file) => {
        onPick(file);
        resetRef.current?.();
      }}
    >
      {(props) => (
        <Button
          {...props}
          variant={primary ? 'filled' : 'default'}
          disabled={disabled}
        >
          {label}
        </Button>
      )}
    </FileButton>
  );
}
