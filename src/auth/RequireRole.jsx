import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export default function RequireRole({ roles }) {
  const { role, loading } = useAuth();
  if (loading) return <p className="page-sub">Loading…</p>;
  if (!roles.includes(role)) return <Navigate to="/signin" replace />;
  return <Outlet />;
}
