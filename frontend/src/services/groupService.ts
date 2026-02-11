import api from './api';
import { Group, GroupDetail } from '../types';

interface CreateGroupRequest {
  name: string;
  description?: string;
}

interface UpdateGroupRequest {
  name?: string;
  description?: string;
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

  async getGroupDetail(groupId: number): Promise<GroupDetail> {
    const response = await api.get<GroupDetail>(`/groups/${groupId}`);
    return response.data;
  },
};
