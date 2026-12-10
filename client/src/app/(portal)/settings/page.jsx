import { AccountSettingsPage } from '@/features/auth/ChangePasswordPage';

export const metadata = {
  title: 'Account Settings',
  description: 'Manage your Capacity Connect account settings and password.',
};

export default function SettingsRoute() {
  return <AccountSettingsPage />;
}
