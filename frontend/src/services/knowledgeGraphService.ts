import api from './api';
import { KnowledgeGraph, GraphNode, GraphEdge } from '../types';

export const knowledgeGraphService = {
  // 获取知识图谱
  async getKnowledgeGraph(documentId: number): Promise<KnowledgeGraph> {
    const response = await api.get<KnowledgeGraph>(`/knowledge-graph/${documentId}`);
    return response.data;
  },

  // 保存知识图谱
  async saveKnowledgeGraph(
    documentId: number,
    nodes: GraphNode[],
    edges: GraphEdge[],
    layoutConfig?: Record<string, unknown>
  ): Promise<KnowledgeGraph> {
    const response = await api.put<KnowledgeGraph>(`/knowledge-graph/${documentId}`, {
      nodes,
      edges,
      layout_config: layoutConfig,
    });
    return response.data;
  },

  // 从标注生成图谱
  async generateFromAnnotations(documentId: number): Promise<KnowledgeGraph> {
    const response = await api.post<KnowledgeGraph>(
      `/knowledge-graph/${documentId}/generate`
    );
    return response.data;
  },
};
