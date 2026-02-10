import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUserStore } from '../stores/documentStore';
import { Spin } from 'antd';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const navigate = useNavigate();
  const { isAuthenticated, setUser, logout } = useUserStore();
  const [initialized, setInitialized] = useState(false);

  // 初始化：检查 token 并恢复登录状态
  const initAuth = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      try {
        // 获取用户信息
        const response = await fetch('/api/v1/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (response.ok) {
          const user = await response.json();
          setUser(user);
        } else {
          localStorage.removeItem('accessToken');
          logout();
        }
      } catch {
        localStorage.removeItem('accessToken');
        logout();
      }
    }
    setInitialized(true);
  }, [setUser, logout]);

  useEffect(() => {
    if (!initialized) {
      initAuth();
    }
  }, [initialized, initAuth]);

  // 初始化完成前显示 loading
  if (!initialized) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" tip="加载中..." />
      </div>
    );
  }

  // 未登录则跳转登录页
  if (!isAuthenticated) {
    navigate('/login', { replace: true });
    return null;
  }

  return <>{children}</>;
}
