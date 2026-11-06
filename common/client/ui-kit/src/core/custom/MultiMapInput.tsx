import {
  ScalarMapInput,
  type ScalarMapInputProps,
} from './ScalarMapInput/ScalarMapInput.tsx';

type MultiMapInputProps = Omit<ScalarMapInputProps, 'uniqueKeys'>;

export const MultiMapInput = (props: MultiMapInputProps) => (
  <ScalarMapInput {...props} uniqueKeys={false} />
);
