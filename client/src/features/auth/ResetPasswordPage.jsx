'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '@/components';
import { applyServerValidationErrors, useZodForm } from '@/utils/form';
import { authApi } from './api';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { resetPasswordSchema } from './schemas';

export function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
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
      router.replace('/login');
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
            <Link
              href="/login"
              className="block text-center text-sm text-ink-muted hover:underline"
            >
              Back to Sign in
            </Link>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default ResetPasswordPage;
