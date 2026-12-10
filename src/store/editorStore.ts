import { create } from 'zustand';

export interface SelectedEditorImage {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  previewDataUrl: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface EditorState {
  selectedImage: SelectedEditorImage | null;
  activeJobId: string | null;
  comparisonPercent: number;
  viewMode: 'split' | 'result' | 'original';
  toasts: ToastMessage[];
  setSelectedImage: (image: SelectedEditorImage | null) => void;
  setActiveJobId: (jobId: string | null) => void;
  setComparisonPercent: (percent: number) => void;
  setViewMode: (mode: 'split' | 'result' | 'original') => void;
  resetEditor: () => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const JOB_STORAGE_KEY = 'snapcut_active_job_id';

function readStoredJobId(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(JOB_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export const useEditorStore = create<EditorState>((set) => ({
  selectedImage: null,
  activeJobId: readStoredJobId(),
  comparisonPercent: 50,
  viewMode: 'split',
  toasts: [],
  setSelectedImage: (selectedImage) => set({ selectedImage }),
  setActiveJobId: (activeJobId) => {
    try {
      if (activeJobId) {
        window.sessionStorage.setItem(JOB_STORAGE_KEY, activeJobId);
      } else {
        window.sessionStorage.removeItem(JOB_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures
    }
    set({ activeJobId });
  },
  setComparisonPercent: (comparisonPercent) =>
    set({ comparisonPercent: Math.max(0, Math.min(100, comparisonPercent)) }),
  setViewMode: (viewMode) => set({ viewMode }),
  resetEditor: () => {
    try {
      window.sessionStorage.removeItem(JOB_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    set({ selectedImage: null, activeJobId: null, comparisonPercent: 50, viewMode: 'split' });
  },
  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 5000);
  },
  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));
