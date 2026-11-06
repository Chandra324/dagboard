// The state of Restore from a backup across its steps: the step it shows, and the flow that the
// steps' answers belong to. Each pick starts a flow, and closing ends it, so an answer for an
// earlier flow is dropped.
import { useRef, useState } from 'react';

import useOverlayStore from '../../hooks/useOverlayStore.ts';
import { PICK, type ShowStep, type Step } from './restore-step.ts';

export interface RestoreFlow {
  step: Step;
  /** Ends the flow, goes back to the first step, and closes the modal. */
  close: () => void;
  /** Shows the steps of the flow that is current now, and drops them once it ends. */
  inFlow: () => ShowStep;
  /** Ends the current flow and starts a new one, whose steps it shows. */
  begin: () => ShowStep;
}

export function useRestoreFlow(): RestoreFlow {
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);

  const [step, setStep] = useState<Step>(PICK);
  const flow = useRef(0);

  const close = () => {
    flow.current++;
    setStep(PICK);
    setActiveOverlay(null);
  };

  const inFlow = (): ShowStep => {
    const current = flow.current;
    return (next) => {
      if (current === flow.current) setStep(next);
    };
  };

  const begin = () => {
    flow.current++;
    return inFlow();
  };

  return { step, close, inFlow, begin };
}
