import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import ProjectDetailPage from './pages/ProjectDetailPage.jsx';
import ChangeRequestsPage from './pages/ChangeRequestsPage.jsx';
import SubmitChangePage from './pages/SubmitChangePage.jsx';
import ChangeDetailPage from './pages/ChangeDetailPage.jsx';

function ProtectedPage({ children, allowedRoles }) {
  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedPage>
                <DashboardPage />
              </ProtectedPage>
            }
          />
          <Route
            path="/projects"
            element={
              <ProtectedPage>
                <ProjectsPage />
              </ProtectedPage>
            }
          />
          <Route
            path="/projects/:id"
            element={
              <ProtectedPage>
                <ProjectDetailPage />
              </ProtectedPage>
            }
          />
          <Route
            path="/changes"
            element={
              <ProtectedPage>
                <ChangeRequestsPage />
              </ProtectedPage>
            }
          />
          <Route
            path="/changes/new"
            element={
              <ProtectedPage allowedRoles={['developer']}>
                <SubmitChangePage />
              </ProtectedPage>
            }
          />
          <Route
            path="/changes/:id"
            element={
              <ProtectedPage>
                <ChangeDetailPage />
              </ProtectedPage>
            }
          />

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
