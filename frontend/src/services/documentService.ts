import api from './api';
import { Document } from '../types';

export interface DocumentListResponse {
  documents: Document[];
  total: number;
}

export const documentService = {
  // 获取文档列表
  async getDocuments(): Promise<Document[]> {
    const response = await api.get<DocumentListResponse>('/documents');
    return response.data.documents;
  },

  // 获取单个文档
  async getDocument(id: number, groupId?: number): Promise<Document> {
    const response = await api.get<Document>(`/documents/${id}`, {
      params: groupId ? { group_id: groupId } : undefined,
    });
    return response.data;
  },

  // 上传文档
  async uploadDocument(
    file: File,
    onProgress?: (progress: number) => void
  ): Promise<Document> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post<Document>('/documents/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total && onProgress) {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(progress);
        }
      },
    });

    return response.data;
  },

  // 删除文档
  async deleteDocument(id: number): Promise<void> {
    await api.delete(`/documents/${id}`);
  },

  // 下载文档（返回 blob URL，调用者负责 revoke）
  async downloadDocument(id: number, groupId?: number): Promise<string> {
    const response = await api.get(`/documents/${id}/file`, {
      responseType: 'blob',
      params: groupId ? { group_id: groupId } : undefined,
    });
    return URL.createObjectURL(response.data);
  },

  // 计算本地文件 Hash
  async computeFileHash(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  },
};
