export const ROLE_HOME = {
  trainee: '/trainee/dashboard',
  trainer: '/trainer/dashboard',
  admin: '/admin/dashboard',
};

export function getDashboardPathForRole(role) {
  return ROLE_HOME[role] || '/trainee/dashboard';
}

export function getSafeRedirectPath(nextPath, fallback = '/') {
  if (typeof nextPath !== 'string') return fallback;
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}
