import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGuard } from './AuthGuard';
import { AuthPage } from '../pages/AuthPage';
import { SettingsPage } from '../pages/SettingsPage';
import { TaskEditPage } from '../pages/TaskEditPage';
import { TaskListPage } from '../pages/TaskListPage';
import { TrashPage } from '../pages/TrashPage';

// 画面の経路（詳細設計 1-4 / 2-2）。画面の中身は後続の機能で実装する。
export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route
          path="/"
          element={
            <AuthGuard>
              <TaskListPage />
            </AuthGuard>
          }
        />
        <Route
          path="/tasks/:taskId"
          element={
            <AuthGuard>
              <TaskEditPage />
            </AuthGuard>
          }
        />
        <Route
          path="/settings"
          element={
            <AuthGuard>
              <SettingsPage />
            </AuthGuard>
          }
        />
        <Route
          path="/trash"
          element={
            <AuthGuard>
              <TrashPage />
            </AuthGuard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
