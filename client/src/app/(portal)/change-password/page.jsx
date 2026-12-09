import { AccountSettingsPage } from '@/features/auth/ChangePasswordPage';

export const metadata = {
  title: 'Change Password',
  description: 'Update your Capacity Connect account password.',
};

export default function ChangePasswordRoute() {
  return <AccountSettingsPage />;
}
