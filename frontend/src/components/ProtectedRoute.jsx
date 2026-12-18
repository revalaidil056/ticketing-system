import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ adminOnly = false, disallowedRoles = [], redirectTo = '/dashboard' }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!['admin', 'agent'].includes(user.role)) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to={redirectTo} replace />;
  if (disallowedRoles.includes(user.role)) return <Navigate to={redirectTo} replace />;
  return <Outlet />;
}
