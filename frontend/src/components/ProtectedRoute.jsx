import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// No user: go to login. Rider on an admin page: go to stations.
// Admin on a rider page: go to the admin home.
export default function ProtectedRoute({ role }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role === 'admin' && user.role !== 'admin') return <Navigate to="/stations" replace />;
  if (role === 'rider' && user.role === 'admin') return <Navigate to="/admin/stats" replace />;
  return <Outlet />;
}
