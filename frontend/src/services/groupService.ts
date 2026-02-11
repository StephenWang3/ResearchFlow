import api from './api';
import { Document, Group, GroupDetail } from '../types';

interface CreateGroupRequest {
  name: string;
  description?: string;
}

interface UpdateGroupRequest {
  name?: string;
  description?: string;
}

interface DocumentListResponse {
  documents: Document[];
  total: number;
}

interface ShareDocumentResponse {
  copied_annotation_count: number;
  skipped_annotation_count: number;
  already_shared: boolean;
}

interface SyncAnnotationsResponse {
  copied_annotation_count: number;
  skipped_annotation_count: number;
  message: string;
}

export const groupService = {
  async getMyGroups(): Promise<Group[]> {
    const response = await api.get<Group[]>('/groups');
    return response.data;
  },

  async createGroup(payload: CreateGroupRequest): Promise<Group> {
    const response = await api.post<Group>('/groups', payload);
    return response.data;
  },

  async joinGroup(groupId: number): Promise<Group> {
    const response = await api.post<Group>(`/groups/${groupId}/join`);
    return response.data;
  },

  async updateGroup(groupId: number, payload: UpdateGroupRequest): Promise<Group> {
    const response = await api.put<Group>(`/groups/${groupId}`, payload);
    return response.data;
  },

  async leaveGroup(groupId: number): Promise<void> {
    await api.post(`/groups/${groupId}/leave`);
  },

  async transferOwnership(groupId: number, newOwnerId: number): Promise<Group> {
    const response = await api.post<Group>(`/groups/${groupId}/transfer-ownership`, {
      new_owner_id: newOwnerId,
    });
    return response.data;
  },

  async deleteGroup(groupId: number): Promise<void> {
    await api.delete(`/groups/${groupId}`);
  },

  async updateMemberRole(groupId: number, memberUserId: number, role: 'admin' | 'member'): Promise<GroupDetail> {
    const response = await api.patch<GroupDetail>(`/groups/${groupId}/members/${memberUserId}/role`, { role });
    return response.data;
  },

  async removeMember(groupId: number, memberUserId: number): Promise<void> {
    await api.delete(`/groups/${groupId}/members/${memberUserId}`);
  },

  async getGroupDocuments(groupId: number): Promise<Document[]> {
    const response = await api.get<DocumentListResponse>(`/groups/${groupId}/documents`);
    return response.data.documents;
  },

  async shareDocumentToGroup(
    groupId: number,
    documentId: number,
    copyAnnotations: boolean = false
  ): Promise<ShareDocumentResponse> {
    const response = await api.post<ShareDocumentResponse>(
      `/groups/${groupId}/documents/${documentId}/share`,
      { copy_annotations: copyAnnotations }
    );
    return response.data;
  },

  async unshareDocumentFromGroup(groupId: number, documentId: number): Promise<void> {
    await api.post(`/groups/${groupId}/documents/${documentId}/unshare`);
  },

  async syncAnnotationsToGroup(groupId: number, documentId: number): Promise<SyncAnnotationsResponse> {
    const response = await api.post<SyncAnnotationsResponse>(
      `/groups/${groupId}/documents/${documentId}/sync-annotations`
    );
    return response.data;
  },

  async getGroupDetail(groupId: number): Promise<GroupDetail> {
    const response = await api.get<GroupDetail>(`/groups/${groupId}`);
    return response.data;
  },
};
