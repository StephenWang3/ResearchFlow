import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Document } from '../types';
import { documentService } from '../services/documentService';
import { groupService } from '../services/groupService';

interface DocumentState {
  // 兼容旧字段：documents 表示个人文档
  documents: Document[];
  personalDocuments: Document[];
  groupDocuments: Document[];
  activeGroupId: number | null;
  currentDocument: Document | null;
  isLoading: boolean;
  uploadProgress: number;

  fetchDocuments: () => Promise<void>;
  fetchGroupDocuments: (groupId: number) => Promise<void>;
  setActiveGroupId: (groupId: number | null) => void;
  setCurrentDocument: (doc: Document | null) => void;
  uploadDocument: (file: File, onProgress?: (p: number) => void) => Promise<Document>;
  shareDocumentToGroup: (
    documentId: number,
    groupId: number,
    copyAnnotations?: boolean
  ) => Promise<{ copied: number; skipped: number; alreadyShared: boolean }>;
  syncAnnotationsToGroup: (
    documentId: number,
    groupId: number
  ) => Promise<{ copied: number; skipped: number; message: string }>;
  unshareDocumentFromGroup: (documentId: number, groupId: number) => Promise<void>;
  deleteDocument: (id: number) => Promise<void>;
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documents: [],
  personalDocuments: [],
  groupDocuments: [],
  activeGroupId: null,
  currentDocument: null,
  isLoading: false,
  uploadProgress: 0,

  fetchDocuments: async () => {
    set({ isLoading: true });
    try {
      const documents = await documentService.getDocuments();
      set({ documents, personalDocuments: documents });
    } finally {
      set({ isLoading: false });
    }
  },

  fetchGroupDocuments: async (groupId) => {
    set({ isLoading: true, activeGroupId: groupId });
    try {
      const documents = await groupService.getGroupDocuments(groupId);
      set({ groupDocuments: documents });
    } finally {
      set({ isLoading: false });
    }
  },

  setActiveGroupId: (groupId) => set({ activeGroupId: groupId }),

  setCurrentDocument: (doc) => {
    set({ currentDocument: doc });
  },

  uploadDocument: async (file, onProgress) => {
    set({ uploadProgress: 0 });
    try {
      const document = await documentService.uploadDocument(file, onProgress);
      set((state) => ({
        documents: [...state.documents, document],
        personalDocuments: [...state.personalDocuments, document],
        uploadProgress: 100,
      }));
      return document;
    } finally {
      set({ uploadProgress: 0 });
    }
  },

  shareDocumentToGroup: async (documentId, groupId, copyAnnotations = false) => {
    const result = await groupService.shareDocumentToGroup(groupId, documentId, copyAnnotations);
    if (get().activeGroupId === groupId) {
      await get().fetchGroupDocuments(groupId);
    }
    return {
      copied: result.copied_annotation_count,
      skipped: result.skipped_annotation_count,
      alreadyShared: result.already_shared,
    };
  },

  syncAnnotationsToGroup: async (documentId, groupId) => {
    const result = await groupService.syncAnnotationsToGroup(groupId, documentId);
    return {
      copied: result.copied_annotation_count,
      skipped: result.skipped_annotation_count,
      message: result.message,
    };
  },

  unshareDocumentFromGroup: async (documentId, groupId) => {
    await groupService.unshareDocumentFromGroup(groupId, documentId);
    if (get().activeGroupId === groupId) {
      set((state) => ({
        groupDocuments: state.groupDocuments.filter((d) => d.id !== documentId),
      }));
    }
  },

  deleteDocument: async (id) => {
    await documentService.deleteDocument(id);
    set((state) => ({
      documents: state.documents.filter((d) => d.id !== id),
      personalDocuments: state.personalDocuments.filter((d) => d.id !== id),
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
