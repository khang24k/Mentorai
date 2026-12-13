import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { VerifyResetOtpPage } from './pages/VerifyResetOtpPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { ProfilePage } from './pages/ProfilePage';
import { DashboardPage } from './pages/DashboardPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { SubjectDetailPage } from './pages/SubjectDetailPage';
import { TasksPage } from './pages/TasksPage';
import { AcademicProgramPage } from './pages/AcademicProgramPage';
import { CalendarPage } from './pages/CalendarPage';
import { AiChatPage } from './pages/AiChatPage';
import { AdminAiKeysPage } from './pages/admin/AdminAiKeysPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AdminRoute } from './components/common/AdminRoute';
import { getDefaultHomeRoute, useAuthStore } from './stores/authStore';

const App: React.FC = () => {
  const { isAuthenticated, user, loadFromStorage, fetchProfile } = useAuthStore();
  const defaultHome = getDefaultHomeRoute(user);

  useEffect(() => {
    loadFromStorage();

    if (useAuthStore.getState().isAuthenticated) {
      void fetchProfile().catch(() => {});
    }

    const handleStorageChange = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === 'accessToken' ||
        event.key === 'refreshToken' ||
        event.key === 'user'
      ) {
        loadFromStorage();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [loadFromStorage, fetchProfile]);

  useEffect(() => {
    const preventPinchZoom = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    };
    const preventGesture = (event: Event) => {
      event.preventDefault();
    };

    document.addEventListener('touchmove', preventPinchZoom, { passive: false });
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });

    return () => {
      document.removeEventListener('touchmove', preventPinchZoom);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
    };
  }, []);

  return (
    <>
      <Toaster 
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: '#1e293b',
            color: '#fff',
            fontSize: '13px',
            borderRadius: '10px',
            border: '1px solid #334155',
          },
          success: {
            style: {
              background: '#064e3b',
              color: '#a7f3d0',
              border: '1px solid #059669',
            },
          },
          error: {
            style: {
              background: '#4c0519',
              color: '#fecdd3',
              border: '1px solid #e11d48',
            },
          },
        }} 
      />
      
      <Routes>
        <Route 
          path="/login" 
          element={isAuthenticated ? <Navigate to={defaultHome} replace /> : <LoginPage />} 
        />
        <Route 
          path="/register" 
          element={isAuthenticated ? <Navigate to={defaultHome} replace /> : <RegisterPage />} 
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/verify-reset-otp" element={<VerifyResetOtpPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/ai-keys" element={<AdminAiKeysPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/subjects/:id" element={<SubjectDetailPage />} />
          <Route path="/curriculum" element={<AcademicProgramPage />} />
          <Route path="/plans" element={<Navigate to="/curriculum?tab=semesters" replace />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/ai-chat" element={<AiChatPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          {/* Add more protected routes here */}
        </Route>
        
        <Route path="/" element={<Navigate to={isAuthenticated ? defaultHome : '/login'} replace />} />
        <Route path="*" element={<Navigate to={isAuthenticated ? defaultHome : '/login'} replace />} />
      </Routes>
    </>
  );
};

export default App;
