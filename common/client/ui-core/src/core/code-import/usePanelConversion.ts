import { t } from '@microquant/model/core/i18n/locale';
import type {
  CodeImport,
  CodeImportOperation,
  CodeImportResult,
} from '@microquant/api-core';
import { create } from 'zustand';

import { isAiKeyRefused, rejectionMessage } from '../backend/errors.ts';
import { convertPicked, type Convertible } from './conversion.ts';

/** A conversion that the assistant's panel shows, from the question that asked it to its review. */
export interface PanelConversion {
  /** The prompt and its files, or its repo's URL. */
  picked: Convertible;
  /** What the panel says under the question while the assistant isn't ready, if anything. */
  note?: string;
  /** Waiting for the assistant, converting, converted, its result accepted, or failed. */
  status: 'waiting' | 'converting' | 'converted' | 'accepted' | 'failed';
  /** The operations so far, the latest last. */
  operations: CodeImportOperation[];
  result?: CodeImportResult;
  /** The backend's message when it failed. */
  message?: string;
  /** Whether it failed because the AI vendor refused the user's key, which the edition's setup changes. */
  keyRefused?: boolean;
}

interface PanelConversionState {
  conversion: PanelConversion | undefined;
  /** Shows `picked`'s conversion, waiting for the assistant, in place of the conversation. */
  ask: (picked: Convertible, note?: string) => void;
  /** Runs the conversion shown, once the assistant is ready, in `org` on a backend with orgs. */
  run: (codeImport: CodeImport, org: string | undefined) => void;
  /** Stops the conversion that runs, and shows it as failed. */
  cancel: () => void;
  /** Marks the result accepted, once the review imported it or kept it. */
  accept: () => void;
  /** Drops the conversion, which stops it, so the panel shows the conversation. */
  clear: () => void;
}

// The conversion that runs, which cancel and clear stop
let running: AbortController | undefined;

const stop = () => {
  running?.abort(
    new DOMException('The conversion was cancelled', 'AbortError')
  );
  running = undefined;
};

/**
 * The conversion that the single-user prompt hands the assistant's panel, which runs it
 * with the conversion's own request and shows it as it goes. It outlives the panel, so closing the
 * panel neither stops it nor drops its result.
 */
export const usePanelConversion = create<PanelConversionState>((set, get) => ({
  conversion: undefined,
  ask: (picked, note) => {
    stop();
    set({
      conversion: { picked, note, status: 'waiting', operations: [] },
    });
  },
  run: (codeImport, org) => {
    const asked = get().conversion;
    if (!asked) return;
    stop();
    const controller = new AbortController();
    running = controller;
    // Each answer is shown only while its run is the current one
    const show = (next: Partial<PanelConversion>) => {
      const { conversion } = get();
      if (running === controller && conversion) {
        set({ conversion: { ...conversion, ...next } });
      }
    };
    const operations: CodeImportOperation[] = [];
    show({
      status: 'converting',
      operations,
      result: undefined,
      message: undefined,
      keyRefused: undefined,
    });
    convertPicked(
      codeImport,
      asked.picked,
      org,
      (operation) => {
        operations.push(operation);
        show({ operations: [...operations] });
      },
      controller.signal
    )
      .then((result) => show({ status: 'converted', result }))
      .catch(async (error: unknown) =>
        show({
          status: 'failed',
          message: await rejectionMessage(error),
          keyRefused: await isAiKeyRefused(error),
        })
      )
      .finally(() => {
        if (running === controller) running = undefined;
      });
  },
  cancel: () => {
    const { conversion } = get();
    stop();
    if (conversion?.status === 'converting') {
      set({
        conversion: {
          ...conversion,
          status: 'failed',
          message: t('The conversion was cancelled, and nothing was saved.'),
        },
      });
    }
  },
  accept: () => {
    const { conversion } = get();
    if (conversion?.status === 'converted') {
      set({ conversion: { ...conversion, status: 'accepted' } });
    }
  },
  clear: () => {
    stop();
    set({ conversion: undefined });
  },
}));
