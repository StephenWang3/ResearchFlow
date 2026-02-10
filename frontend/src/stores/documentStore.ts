import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Document } from '../types';
import { documentService } from '../services/documentService';

interface DocumentState {
  documents: Document[];
  currentDocument: Document | null;
  isLoading: boolean;
  uploadProgress: number;

  fetchDocuments: () => Promise<void>;
  setCurrentDocument: (doc: Document | null) => void;
  uploadDocument: (file: File, onProgress?: (p: number) => void) => Promise<Document>;
  deleteDocument: (id: number) => Promise<void>;
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documents: [],
  currentDocument: null,
  isLoading: false,
  uploadProgress: 0,

  fetchDocuments: async () => {
    set({ isLoading: true });
    try {
      const documents = await documentService.getDocuments();
      set({ documents });
    } finally {
      set({ isLoading: false });
    }
  },

  setCurrentDocument: (doc) => {
    set({ currentDocument: doc });
  },

  uploadDocument: async (file, onProgress) => {
    set({ uploadProgress: 0 });
    try {
      const document = await documentService.uploadDocument(file, onProgress);
      set((state) => ({
        documents: [...state.documents, document],
        uploadProgress: 100,
      }));
      return document;
    } finally {
      set({ uploadProgress: 0 });
    }
  },

  deleteDocument: async (id) => {
    await documentService.deleteDocument(id);
    set((state) => ({
      documents: state.documents.filter((d) => d.id !== id),
      currentDocument:
        state.currentDocument?.id === id ? null : state.currentDocument,
    }));
  },
}));

// 用户状态
interface UserState {
  user: { id: number; email: string; username: string } | null;
  isAuthenticated: boolean;

  setUser: (user: { id: number; email: string; username: string } | null) => void;
  logout: () => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,

      setUser: (user) => set({ user, isAuthenticated: !!user }),
      logout: () => {
        localStorage.removeItem('accessToken');
        set({ user: null, isAuthenticated: false });
      },
    }),
    {
      name: 'user-storage',
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    }
  )
);
