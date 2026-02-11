import { create } from 'zustand';
import { Annotation, AnnotationType, NormalizedCoordinates } from '../types';
import { annotationService } from '../services/annotationService';

interface AnnotationState {
  annotations: Annotation[];
  selectedAnnotationId: number | null;
  isLoading: boolean;
  currentGroupId: number | null;
  authorFilter: 'all' | 'me' | number;

  fetchAnnotations: (documentId: number, groupId?: number, authorUserId?: number) => Promise<void>;
  setCurrentGroupId: (groupId: number | null) => void;
  setAuthorFilter: (filter: 'all' | 'me' | number) => void;
  addAnnotation: (annotation: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>) => Promise<Annotation>;
  updateAnnotation: (id: number, data: Partial<Annotation>) => Promise<void>;
  deleteAnnotation: (id: number) => Promise<void>;
  selectAnnotation: (id: number | null) => void;

  // 筛选
  getAnnotationsByPage: (page: number) => Annotation[];
  getAnnotationsByType: (type: AnnotationType) => Annotation[];
  getFilteredAnnotations: (currentUserId?: number | null) => Annotation[];
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  annotations: [],
  selectedAnnotationId: null,
  isLoading: false,
  currentGroupId: null,
  authorFilter: 'all',

  fetchAnnotations: async (documentId, groupId, authorUserId) => {
    set({ isLoading: true });
    try {
      const annotations = await annotationService.getAnnotations(documentId, groupId, authorUserId);
      set({ annotations });
    } finally {
      set({ isLoading: false });
    }
  },

  setCurrentGroupId: (groupId) => set({ currentGroupId: groupId }),
  setAuthorFilter: (filter) => set({ authorFilter: filter }),

  addAnnotation: async (annotation) => {
    const newAnnotation = await annotationService.createAnnotation({
      document_id: annotation.document_id,
      group_id: annotation.group_id || undefined,
      type: annotation.type,
      page_number: annotation.page_number,
      coordinates: annotation.coordinates,
      color: annotation.color,
      stroke_width: annotation.stroke_width,
      content: annotation.content,
    });
    set((state) => ({
      annotations: [...state.annotations, newAnnotation],
    }));
    return newAnnotation;
  },

  updateAnnotation: async (id, data) => {
    const payload = {
      ...data,
      group_id: data.group_id ?? undefined,
    };
    await annotationService.updateAnnotation(id, payload);
    set((state) => ({
      annotations: state.annotations.map((a) =>
        a.id === id ? { ...a, ...data } : a
      ),
    }));
  },

  deleteAnnotation: async (id) => {
    await annotationService.deleteAnnotation(id);
    set((state) => ({
      annotations: state.annotations.filter((a) => a.id !== id),
      selectedAnnotationId: state.selectedAnnotationId === id ? null : state.selectedAnnotationId,
    }));
  },

  selectAnnotation: (id) => {
    set({ selectedAnnotationId: id });
  },

  getAnnotationsByPage: (page) => {
    return get().annotations.filter((a) => a.page_number === page);
  },

  getAnnotationsByType: (type) => {
    return get().annotations.filter((a) => a.type === type);
  },

  getFilteredAnnotations: (currentUserId) => {
    const { annotations, authorFilter } = get();
    if (authorFilter === 'all') {
      return annotations;
    }
    if (authorFilter === 'me') {
      if (!currentUserId) {
        return annotations;
      }
      return annotations.filter((annotation) => annotation.user_id === currentUserId);
    }
    return annotations.filter((annotation) => annotation.user_id === authorFilter);
  },
}));

// 标注工具状态
interface AnnotationToolState {
  activeTool: AnnotationType | 'select' | 'comment';
  activeColor: string;
  strokeWidth: number;

  setActiveTool: (tool: AnnotationType | 'select' | 'comment') => void;
  setActiveColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
}

export const useAnnotationToolStore = create<AnnotationToolState>((set) => ({
  activeTool: 'select',
  activeColor: '#FFEB3B',
  strokeWidth: 2,

  setActiveTool: (tool) => set({ activeTool: tool }),
  setActiveColor: (color) => set({ activeColor: color }),
  setStrokeWidth: (width) => set({ strokeWidth: width }),
}));

// 颜色选项
export const ANNOTATION_COLORS = [
  '#FFEB3B', // 黄色
  '#4CAF50', // 绿色
  '#2196F3', // 蓝色
  '#E91E63', // 粉色
  '#9C27B0', // 紫色
  '#FF5722', // 橙色
  '#795548', // 棕色
  '#000000', // 黑色
];
