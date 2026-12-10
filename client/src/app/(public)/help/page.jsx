import { HelpGuideView } from '@/features/help';

export const metadata = {
  title: 'Help Center',
  description: 'Role-tailored step-by-step guides and FAQs for Capacity Connect.',
};

export default function HelpRoute() {
  return <HelpGuideView />;
}
