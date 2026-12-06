import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
import { authApi } from './api.js';
import { PasswordStrengthMeter } from './PasswordStrengthMeter.jsx';
import { resetPasswordSchema } from './schemas.js';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(resetPasswordSchema, {
    defaultValues: { token: searchParams.get('token') || '' },
  });
  const passwordValue = watch('password');

  const onSubmit = async values => {
    setFormError(null);
    try {
      await authApi.resetPassword(values);
      navigate('/login', { replace: true });
    } catch (err) {
      setFormError(applyServerValidationErrors(err, setError));
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Choose a new password</CardTitle>
          <CardDescription>
            Enter the reset token from your email and a new password.
          </CardDescription>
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
              label="Reset token"
              required
              error={errors.token?.message}
              {...register('token')}
            />
            <Input
              label="New password"
              type="password"
              required
              helperText="At least 8 characters with uppercase, lowercase, and a number."
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordStrengthMeter password={passwordValue} />
            <Button type="submit" className="w-full" loading={isSubmitting}>
              Reset password
            </Button>
            <Link to="/login" className="block text-center text-sm text-ink-muted hover:underline">
              Back to Sign in
            </Link>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default ResetPasswordPage;
