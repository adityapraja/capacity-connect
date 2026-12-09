'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
} from '@/components';
import { applyServerValidationErrors, useZodForm } from '@/utils/form';
import { authApi } from './api';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { signupSchema } from './schemas';

const ROLE_OPTIONS = [
  { value: 'trainee', label: 'Trainee' },
  { value: 'trainer', label: 'Trainer' },
];

export function SignupPage() {
  const router = useRouter();
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(signupSchema, {
    defaultValues: { requestedRole: 'trainee' },
  });
  const passwordValue = watch('password');

  const onSubmit = async values => {
    setFormError(null);
    try {
      await authApi.register(values);
      router.replace(`/pending-approval?email=${encodeURIComponent(values.email)}`);
    } catch (err) {
      setFormError(applyServerValidationErrors(err, setError));
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Create an account</CardTitle>
          <CardDescription>
            Registrations require administrator approval before you can sign in.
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
            <Input label="Full name" required error={errors.name?.message} {...register('name')} />
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              required
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Organization"
              error={errors.organization?.message}
              {...register('organization')}
            />
            <Select
              label="Requested role"
              required
              options={ROLE_OPTIONS}
              placeholder=""
              error={errors.requestedRole?.message}
              {...register('requestedRole')}
            />
            <Input
              label="Password"
              type="password"
              autoComplete="new-password"
              required
              helperText="At least 8 characters with uppercase, lowercase, and a number."
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordStrengthMeter password={passwordValue} />

            <Button type="submit" className="w-full" loading={isSubmitting}>
              Submit registration
            </Button>

            <p className="text-center text-sm text-ink-muted">
              Already approved?{' '}
              <Link href="/login" className="font-medium text-primary-700 hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default SignupPage;
