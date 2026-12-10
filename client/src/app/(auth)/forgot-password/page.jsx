import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';

export const metadata = {
  title: 'Forgot Password',
  description: 'Request a password reset link for your Capacity Connect account.',
};

export default function ForgotPasswordRoute() {
  return <ForgotPasswordPage />;
}
