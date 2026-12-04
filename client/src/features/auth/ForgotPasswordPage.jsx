import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { forgotPasswordSchema } from './schemas.js';

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(forgotPasswordSchema);

  const onSubmit = async values => {
    setFormError(null);
    try {
      await authApi.forgotPassword(values);
      setSent(true);
    } catch (err) {
      setFormError(applyServerValidationErrors(err, setError));
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Reset your password</CardTitle>
          <CardDescription>
            Enter your email address to receive a password reset link.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="space-y-4 text-sm">
              <p
                role="status"
                className="rounded-control border border-success-100 bg-success-50 p-3 text-success-700"
              >
                If an account exists for that email, a reset link has been sent.
              </p>
              <Link
                to="/login"
                className="block text-center font-medium text-primary-700 hover:underline"
              >
                Return to Sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {formError && (
                <div
                  role="alert"
                  className="rounded-control border border-danger-100 bg-danger-50 p-3 text-sm text-danger-700"
                >
                  {formError}
                </div>
              )}
              <Input
                label="Email"
                type="email"
                required
                error={errors.email?.message}
                {...register('email')}
              />
              <Button type="submit" className="w-full" loading={isSubmitting}>
                Send reset link
              </Button>
              <Link
                to="/login"
                className="block text-center text-sm text-ink-muted hover:underline"
              >
                Back to Sign in
              </Link>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default ForgotPasswordPage;
