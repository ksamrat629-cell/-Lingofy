import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore.js';
import { SocketProvider } from './context/SocketContext.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards.jsx';
import { LoginPage } from './features/auth/LoginPage.jsx';
import { RegisterPage } from './features/auth/RegisterPage.jsx';
import { ChatWorkspacePage } from './features/chat/ChatWorkspacePage.jsx';
import { ProfilePage } from './features/profile/ProfilePage.jsx';

export default function App() {
  const initializeAuth = useAuthStore((s) => s.initializeAuth);
  const loadLanguages = useAuthStore((s) => s.loadLanguages);

  useEffect(() => {
    initializeAuth();
    loadLanguages();
  }, [initializeAuth, loadLanguages]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <SocketProvider>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <ChatWorkspacePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </SocketProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
