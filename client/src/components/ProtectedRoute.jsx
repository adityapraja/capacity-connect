import { Navigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectAuth } from '../features/auth/authSlice.js';

export function ProtectedRoute({ children, roles = [] }) {
  const { isAuthenticated, user } = useSelector(selectAuth);
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (roles.length && !roles.includes(user?.role)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default ProtectedRoute;
