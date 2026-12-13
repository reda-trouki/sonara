import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
}

interface UiState {
  toast: Toast | null;
  showToast: (message: string, kind?: ToastKind) => void;
  hideToast: (id: number) => void;
}

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | null = null;

export const useUiStore = create<UiState>((set, get) => ({
  toast: null,
  showToast: (message, kind = 'info') => {
    const id = nextId++;
    if (timer) clearTimeout(timer);
    set({ toast: { id, message, kind } });
    timer = setTimeout(() => get().hideToast(id), 2800);
  },
  hideToast: (id) => {
    if (get().toast?.id === id) set({ toast: null });
  },
}));

/** Callable from anywhere, including non-React code. */
export const toast = {
  success: (message: string) => useUiStore.getState().showToast(message, 'success'),
  error: (message: string) => useUiStore.getState().showToast(message, 'error'),
  info: (message: string) => useUiStore.getState().showToast(message, 'info'),
};
