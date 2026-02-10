import { create } from 'zustand';
import { Annotation, AnnotationType, NormalizedCoordinates } from '../types';
import { annotationService } from '../services/annotationService';

interface AnnotationState {
  annotations: Annotation[];
  selectedAnnotationId: number | null;
  isLoading: boolean;

  fetchAnnotations: (documentId: number) => Promise<void>;
  addAnnotation: (annotation: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>) => Promise<Annotation>;
  updateAnnotation: (id: number, data: Partial<Annotation>) => Promise<void>;
  deleteAnnotation: (id: number) => Promise<void>;
  selectAnnotation: (id: number | null) => void;

  // 筛选
  getAnnotationsByPage: (page: number) => Annotation[];
  getAnnotationsByType: (type: AnnotationType) => Annotation[];
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  annotations: [],
  selectedAnnotationId: null,
  isLoading: false,

  fetchAnnotations: async (documentId) => {
    set({ isLoading: true });
    try {
      const annotations = await annotationService.getAnnotations(documentId);
      set({ annotations });
    } finally {
      set({ isLoading: false });
    }
  },

  addAnnotation: async (annotation) => {
    const newAnnotation = await annotationService.createAnnotation({
      document_id: annotation.document_id,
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
    await annotationService.updateAnnotation(id, data);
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
