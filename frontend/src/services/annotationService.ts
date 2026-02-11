import api from './api';
import { Annotation, CreateAnnotationRequest, AnnotationConnection } from '../types';

export const annotationService = {
  // 获取文档标注
  async getAnnotations(
    documentId: number,
    groupId?: number,
    authorUserId?: number
  ): Promise<Annotation[]> {
    const params: Record<string, number> = {};
    if (groupId) {
      params.group_id = groupId;
    }
    if (authorUserId) {
      params.author_user_id = authorUserId;
    }
    const response = await api.get<Annotation[]>(`/annotations/doc/${documentId}`, {
      params: Object.keys(params).length ? params : undefined,
    });
    return response.data;
  },

  // 创建标注
  async createAnnotation(data: CreateAnnotationRequest): Promise<Annotation> {
    const response = await api.post<Annotation>('/annotations', data);
    return response.data;
  },

  // 更新标注
  async updateAnnotation(
    id: number,
    data: Partial<CreateAnnotationRequest>
  ): Promise<Annotation> {
    const response = await api.put<Annotation>(`/annotations/${id}`, data);
    return response.data;
  },

  // 删除标注
  async deleteAnnotation(id: number): Promise<void> {
    await api.delete(`/annotations/${id}`);
  },

  // 获取标注关联
  async getConnections(documentId: number): Promise<AnnotationConnection[]> {
    const response = await api.get<AnnotationConnection[]>(
      `/annotations/doc/${documentId}/connections`
    );
    return response.data;
  },

  // 创建关联
  async createConnection(
    sourceAnnotationId: number,
    targetAnnotationId: number,
    relationType: string
  ): Promise<AnnotationConnection> {
    const response = await api.post<AnnotationConnection>('/annotations/connections', {
      source_annotation_id: sourceAnnotationId,
      target_annotation_id: targetAnnotationId,
      relation_type: relationType,
    });
    return response.data;
  },

  // 删除关联
  async deleteConnection(id: number): Promise<void> {
    await api.delete(`/annotations/connections/${id}`);
  },
};
