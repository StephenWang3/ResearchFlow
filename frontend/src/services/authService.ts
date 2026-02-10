import api from './api';
import { User, AuthResponse } from '../types';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
}

export const authService = {
  // 注册
  async register(data: RegisterRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/register', data);
    const token = response.data.access_token;
    if (token) {
      localStorage.setItem('accessToken', token);
    }
    return response.data;
  },

  // 登录
  async login(data: LoginRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/login', data);
    const token = response.data.access_token;
    if (token) {
      localStorage.setItem('accessToken', token);
    }
    return response.data;
  },

  // 登出
  logout(): void {
    localStorage.removeItem('accessToken');
  },

  // 获取当前用户
  async getCurrentUser(): Promise<User> {
    const response = await api.get<User>('/auth/me');
    return response.data;
  },

  // 检查是否已登录
  isAuthenticated(): boolean {
    return !!localStorage.getItem('accessToken');
  },
};
