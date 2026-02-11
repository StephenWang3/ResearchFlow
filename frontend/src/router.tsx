import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Dashboard } from './pages/Dashboard';
import { DocumentViewer } from './pages/DocumentViewer';
import { Groups } from './pages/Groups';
import { KnowledgeGraph } from './pages/KnowledgeGraph';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Settings } from './pages/Settings';

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <Login />,
  },
  {
    path: '/register',
    element: <Register />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <Dashboard />,
      },
      {
        path: 'documents',
        children: [
          {
            index: true,
            element: <Dashboard />,
          },
          {
            path: ':id',
            element: <DocumentViewer />,
          },
          {
            path: ':id/graph',
            element: <KnowledgeGraph />,
          },
        ],
      },
      {
        path: 'groups',
        element: <Groups />,
      },
      {
        path: 'settings',
        element: <Settings />,
      },
    ],
  },
]);
