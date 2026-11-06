import { isEqual } from 'lodash-es';
import { createStore } from 'zustand';

type MutationStoreProps<T> = {
  state: T;
  isDirty: boolean;
};

export type MutationStoreState<T> = MutationStoreProps<T> & {
  update: (fn: (newState: T) => T) => void;
  reset: () => void;
  save: () => Promise<void>;
  delete: () => Promise<void>;
  _initialState: T;
};

export function createMutationStore<T>(
  initialState: T,
  saveFn: (state: T) => Promise<T>,
  deleteFn: () => Promise<T | 'no-state-update'>
) {
  return createStore<MutationStoreState<T>>((set, get) => {
    return {
      state: initialState,
      isDirty: false,
      update: (fn) => {
        set((p) => {
          const newState = fn(p.state);
          return {
            state: newState,
            isDirty: !isEqual(newState, p._initialState),
          };
        });
      },
      reset: () => {
        set((p) => {
          return { state: p._initialState, isDirty: false };
        });
      },
      save: () => {
        return saveFn(get().state).then((updatedState) => {
          set(() => {
            return {
              state: updatedState,
              isDirty: false,
              _initialState: updatedState,
            };
          });
        });
      },
      delete: () => {
        return deleteFn().then((updatedState) => {
          if (updatedState === 'no-state-update') {
            return;
          }
          set(() => {
            return {
              state: updatedState,
              isDirty: false,
              _initialState: updatedState,
            };
          });
        });
      },
      _initialState: initialState,
    };
  });
}
