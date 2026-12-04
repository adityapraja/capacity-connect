import { useState } from 'react';
import {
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
import { authApi } from './api.js';
import { changePasswordSchema } from './schemas.js';

export function ChangePasswordPage() {
  const toast = useToast();
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(changePasswordSchema);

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

  return (
    <div className="mx-auto max-w-lg">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Change password</CardTitle>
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

export default ChangePasswordPage;
