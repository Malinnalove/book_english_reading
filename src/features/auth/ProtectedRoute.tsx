import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div style={{ padding: 24 }}>Loading...</div>;
  }

  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/auth" replace state={{ from }} />;
  }

  return <>{children}</>;
}
