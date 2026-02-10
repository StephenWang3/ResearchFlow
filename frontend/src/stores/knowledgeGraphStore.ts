import { create } from 'zustand';
import { GraphNode, GraphEdge, Annotation } from '../types';
import { knowledgeGraphService } from '../services/knowledgeGraphService';

interface KnowledgeGraphState {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId: string | null;
  isLoading: boolean;

  // 获取图谱
  fetchGraph: (documentId: number) => Promise<void>;

  // 节点操作
  addNode: (node: GraphNode) => void;
  updateNode: (id: string, data: Partial<GraphNode>) => void;
  removeNode: (id: string) => void;
  selectNode: (id: string | null) => void;

  // 边操作
  addEdge: (edge: GraphEdge) => void;
  removeEdge: (id: string) => void;

  // 从标注生成
  generateFromAnnotations: (annotations: Annotation[]) => void;

  // 保存图谱
  saveGraph: (documentId: number) => Promise<void>;
}

export const useKnowledgeGraphStore = create<KnowledgeGraphState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  isLoading: false,

  fetchGraph: async (documentId) => {
    set({ isLoading: true });
    try {
      const graph = await knowledgeGraphService.getKnowledgeGraph(documentId);
      set({
        nodes: graph.nodes || [],
        edges: graph.edges || [],
      });
    } finally {
      set({ isLoading: false });
    }
  },

  addNode: (node) => {
    set((state) => ({
      nodes: [...state.nodes, node],
    }));
  },

  updateNode: (id, data) => {
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === id ? { ...n, ...data } : n
      ),
    }));
  },

  removeNode: (id) => {
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== id),
      edges: state.edges.filter(
        (e) => e.source !== id && e.target !== id
      ),
      selectedNodeId: state.selectedNodeId === id ? null : state.selectedNodeId,
    }));
  },

  selectNode: (id) => {
    set({ selectedNodeId: id });
  },

  addEdge: (edge) => {
    set((state) => ({
      edges: [...state.edges, edge],
    }));
  },

  removeEdge: (id) => {
    set((state) => ({
      edges: state.edges.filter((e) => e.id !== id),
    }));
  },

  generateFromAnnotations: (annotations) => {
    const nodes: GraphNode[] = annotations.map((ann) => ({
      id: `ann_${ann.id}`,
      type: 'annotation' as const,
      position: {
        x: Math.random() * 400,
        y: Math.random() * 400,
      },
      data: {
        label: ann.content?.slice(0, 50) || ann.type,
        annotation_type: ann.type,
        page_number: ann.page_number,
        color: ann.color,
        annotation_data: ann,
      },
    }));

    set({ nodes, edges: [] });
  },

  saveGraph: async (documentId) => {
    const { nodes, edges } = get();
    await knowledgeGraphService.saveKnowledgeGraph(documentId, nodes, edges);
  },
}));
