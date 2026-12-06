import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '../../components/index.js';
import { applyServerValidationErrors, useZodForm } from '../../utils/form.js';
import { selectAuth, setAuth } from './authSlice.js';
import { authApi, getDashboardPathForRole } from './api.js';
import { loginSchema } from './schemas.js';

export function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { sessionExpired } = useSelector(selectAuth);
  const [statusError, setStatusError] = useState(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(loginSchema);

  const onSubmit = async values => {
    setStatusError(null);
    try {
      const response = await authApi.login(values);
      const { accessToken, expiresIn, user } = response.data;
      dispatch(setAuth({ accessToken, expiresIn, user }));
      const from = location.state?.from?.pathname;
      navigate(from || getDashboardPathForRole(user?.role), { replace: true });
    } catch (err) {
      const code = err?.response?.data?.error?.code;
      const details = err?.response?.data?.error?.details;
      let message = applyServerValidationErrors(err, setError);
      if (code === 'RATE_LIMITED') {
        const retrySec = Number(details?.retryAfterSeconds || 0);
        if (retrySec > 0) {
          const mins = Math.max(1, Math.ceil(retrySec / 60));
          message = `${message} Retry in about ${mins} minute${mins === 1 ? '' : 's'}, or reset your password below.`;
        } else {
          message = `${message} Wait a few minutes or reset your password below.`;
        }
      }
      setStatusError({ code, message });
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Sign in to Capacity Connect</CardTitle>
          <CardDescription>Access your courses, assessments, and training tools.</CardDescription>
        </CardHeader>
        <CardContent>
          {sessionExpired && !statusError && (
            <div
              role="status"
              className="mb-4 rounded-control border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700"
            >
              Your session has expired. Please sign in again.
            </div>
          )}
          {statusError && (
            <div
              role="alert"
              className="mb-4 rounded-control border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
            >
              {statusError.message}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              required
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="flex items-center justify-between text-sm">
              <Link
                to="/forgot-password"
                className="font-medium text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600 rounded"
              >
                Forgot password?
              </Link>
              <Link
                to="/signup"
                className="font-medium text-ink-muted hover:text-ink hover:underline rounded"
              >
                Create account
              </Link>
            </div>

            <Button type="submit" className="w-full" loading={isSubmitting}>
              Sign in
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default LoginPage;
