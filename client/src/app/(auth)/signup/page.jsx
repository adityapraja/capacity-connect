import { SignupPage } from '@/features/auth/SignupPage';

export const metadata = {
  title: 'Create Account',
  description: 'Register for a Capacity Connect trainee or trainer account.',
};

export default function SignupRoute() {
  return <SignupPage />;
}
