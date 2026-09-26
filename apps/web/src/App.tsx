import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';

import { DesignSystemShowcasePage } from './pages/DesignSystemShowcasePage';

import { SubjectsPage } from './pages/SubjectsPage';
import { SubjectDetailPage } from './pages/SubjectDetailPage';
import { TasksPage } from './pages/TasksPage';
import { StudyPlansPage } from './pages/StudyPlansPage';
import { CalendarPage } from './pages/CalendarPage';

import { ProtectedRoute } from './components/common/ProtectedRoute';
import { useAuthStore } from './stores/authStore';

const App: React.FC = () => {
  const { isAuthenticated, loadFromStorage } = useAuthStore();

  useEffect(() => {
    loadFromStorage();
  }, [loadFromStorage]);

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

            background: '#334155', // slate-700
            color: '#fff',
            borderRadius: '8px',
          },
          success: {
            style: {
              background: '#10B981', // emerald-500
              color: '#fff',

            },
          },
          error: {
            style: {

              background: '#4c0519',
              color: '#fecdd3',
              border: '1px solid #e11d48',

              background: '#EF4444', // red-500
              color: '#fff',
            },
          },
        }} 
      />
      
      <Routes>
        <Route 
          path="/login" 
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />} 
        />
        <Route 
          path="/register" 
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <RegisterPage />} 
        />

        {/* Design System Showcase Route */}
        <Route path="/design-system" element={<DesignSystemShowcasePage />} />
        
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/subjects/:id" element={<SubjectDetailPage />} />
          <Route path="/plans" element={<StudyPlansPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          {/* Add more protected routes here */}
        </Route>
        
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
};

export default App;
