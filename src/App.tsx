import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { getSession } from './api/auth';
import BoardPage from './pages/BoardPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';

function RequireAuth({ children }: { children: ReactElement }) {
  return getSession() ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route
        path="/board"
        element={
          <RequireAuth>
            <BoardPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
