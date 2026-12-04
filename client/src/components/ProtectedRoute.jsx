import { Navigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectAuth } from '../features/auth/authSlice.js';
import { SkeletonCard } from './Skeleton.jsx';

export function ProtectedRoute({ children, roles = [] }) {
  const { isAuthenticated, user, isBootstrapping } = useSelector(selectAuth);
  const location = useLocation();

  if (isBootstrapping) {
    return (
      <div className="mx-auto max-w-4xl py-8">
        <SkeletonCard />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (roles.length && !roles.includes(user?.role)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default ProtectedRoute;
