'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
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
import { verifyEmailSchema } from './schemas';

export function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const [verified, setVerified] = useState(false);
  const [formError, setFormError] = useState(null);
  const [autoSubmitting, setAutoSubmitting] = useState(Boolean(initialToken));

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(verifyEmailSchema, {
    defaultValues: { token: initialToken },
  });

  useEffect(() => {
    if (!initialToken) return undefined;
    let cancelled = false;
    async function verifyInitial() {
      setAutoSubmitting(true);
      setFormError(null);
      try {
        await authApi.verifyEmail({ token: initialToken });
        if (!cancelled) setVerified(true);
      } catch (err) {
        if (!cancelled) {
          setFormError(err?.response?.data?.error?.message || 'Verification failed.');
        }
      } finally {
        if (!cancelled) setAutoSubmitting(false);
      }
    }
    verifyInitial();
    return () => {
      cancelled = true;
    };
  }, [initialToken]);

  const onSubmit = async values => {
    setFormError(null);
    try {
      await authApi.verifyEmail(values);
      setVerified(true);
    } catch (err) {
      setFormError(applyServerValidationErrors(err, setError));
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Verify your email</CardTitle>
          <CardDescription>
            Confirm your Capacity Connect email address with the verification token sent at signup.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {autoSubmitting ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-control border border-surface-border bg-surface-subtle p-3 text-sm text-ink-muted"
            >
              Verifying your email address...
            </div>
          ) : verified ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-control border border-success-100 bg-success-50 p-3 text-sm text-success-700"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Your email address is now verified.</span>
            </div>
          ) : (
            <>
              {formError && (
                <div
                  role="alert"
                  className="rounded-control border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
                >
                  {formError}
                </div>
              )}
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <Input
                  label="Verification token"
                  required
                  error={errors.token?.message}
                  {...register('token')}
                />
                <Button type="submit" className="w-full" loading={isSubmitting}>
                  Verify email
                </Button>
              </form>
            </>
          )}

          <div className="flex items-center justify-between text-sm">
            <Link href="/login" className="font-medium text-primary-700 hover:underline">
              Go to Sign in
            </Link>
            <Link href="/settings" className="text-ink-muted hover:text-ink hover:underline">
              Account Settings
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default VerifyEmailPage;
