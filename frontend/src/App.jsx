import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import LandlordDashboard from './pages/landlord/LandlordDashboard';
import TenantDashboard from './pages/tenant/TenantDashboard';
import DashboardShell from './components/common/DashboardShell';
import { isManagementUser } from './utils/authRoles';

function ProtectedRoute({ children, requireManagement }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const isMgmt = isManagementUser(user);
  if (requireManagement === true && !isMgmt) {
    return <Navigate to="/tenant" replace />;
  }
  if (requireManagement === false && isMgmt) {
    return <Navigate to="/landlord" replace />;
  }

  return children;
}

function PublicOnlyRoute({ children }) {
  const { user } = useAuth();

  if (user) {
    return <Navigate to={isManagementUser(user) ? '/landlord' : '/tenant'} replace />;
  }

  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <Register />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/landlord"
            element={
              <ProtectedRoute requireManagement={true}>
                <DashboardShell>
                  <LandlordDashboard />
                </DashboardShell>
              </ProtectedRoute>
            }
          />

          <Route
            path="/tenant"
            element={
              <ProtectedRoute requireManagement={false}>
                <DashboardShell>
                  <TenantDashboard />
                </DashboardShell>
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
