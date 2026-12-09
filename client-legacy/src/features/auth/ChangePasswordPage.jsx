import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Bell, ShieldCheck, User } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from '../../components/index.js';
import { applyServerValidationErrors, useZodForm } from '../../utils/form.js';
import { selectAuth } from './authSlice.js';
import { authApi } from './api.js';
import { PasswordStrengthMeter } from './PasswordStrengthMeter.jsx';
import { changePasswordSchema } from './schemas.js';

export function AccountSettingsPage() {
  const toast = useToast();
  const { user, expiresIn } = useSelector(selectAuth);
  const [formError, setFormError] = useState(null);
  const [resendingVerification, setResendingVerification] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(changePasswordSchema);
  const newPasswordValue = watch('newPassword');

  const onSubmit = async ({ currentPassword, newPassword }) => {
    setFormError(null);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      reset();
      toast.success('Password updated', 'Your password has been changed.');
    } catch (err) {
      setFormError(applyServerValidationErrors(err, setError));
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      const res = await authApi.resendVerification();
      toast.info(res?.data?.alreadyVerified ? 'Already verified' : 'Verification link sent');
    } catch (err) {
      toast.error(err?.response?.data?.error?.message || 'Could not resend verification link.');
    } finally {
      setResendingVerification(false);
    }
  };

  const sessionMinutes = expiresIn > 0 ? Math.max(1, Math.round(expiresIn / 60)) : 15;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Account settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Manage your profile link, active session details, and password security.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Profile &amp; session</CardTitle>
              <CardDescription>Signed-in identity and active session window.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {user?.role && (
                <Badge variant="primary" className="capitalize">
                  {user.role}
                </Badge>
              )}
              {user?.status && (
                <Badge variant={user.status === 'approved' ? 'success' : 'warning'}>
                  {user.status}
                </Badge>
              )}
              <Badge variant={user?.emailVerified ? 'success' : 'warning'}>
                {user?.emailVerified ? 'Email verified' : 'Email unverified'}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">Name</dt>
              <dd className="font-medium text-ink">{user?.name || 'Signed-in user'}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Email</dt>
              <dd className="font-medium text-ink">{user?.email || 'Not available'}</dd>
            </div>
            {user?.organization && (
              <div>
                <dt className="text-ink-muted">Organization</dt>
                <dd className="font-medium text-ink">{user.organization}</dd>
              </div>
            )}
            <div>
              <dt className="text-ink-muted">Access session</dt>
              <dd className="inline-flex items-center gap-1.5 font-medium text-ink">
                <ShieldCheck className="h-4 w-4 text-success-600" aria-hidden="true" />
                Active ({sessionMinutes} min token window)
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2 border-t border-surface-border pt-4">
            <Link to="/profile">
              <Button variant="outline" size="sm" leftIcon={<User className="h-4 w-4" />}>
                Edit Profile
              </Button>
            </Link>
            <Link to="/notifications">
              <Button variant="ghost" size="sm" leftIcon={<Bell className="h-4 w-4" />}>
                Notifications
              </Button>
            </Link>
            {!user?.emailVerified && (
              <Button
                variant="outline"
                size="sm"
                loading={resendingVerification}
                onClick={handleResendVerification}
              >
                Resend verification email
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Updating your password signs out other active sessions.</CardDescription>
        </CardHeader>
        <CardContent>
          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-control border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
            >
              {formError}
            </div>
          )}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label="Current password"
              type="password"
              required
              error={errors.currentPassword?.message}
              {...register('currentPassword')}
            />
            <Input
              label="New password"
              type="password"
              required
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />
            <PasswordStrengthMeter password={newPasswordValue} />
            <Input
              label="Confirm new password"
              type="password"
              required
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <Button type="submit" loading={isSubmitting}>
              Update password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export const ChangePasswordPage = AccountSettingsPage;
export default AccountSettingsPage;
