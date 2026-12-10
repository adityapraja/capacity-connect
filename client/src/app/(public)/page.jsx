import { serverGet } from '@/lib/serverApi';
import { HomeView } from '@/features/home';

export const revalidate = 60;

export const metadata = {
  title: 'Capacity Connect — Learning & Competency Portal',
  description:
    'Develop organizational capacity with structured training courses, verified trainer expertise, assessments, and verifiable certificates.',
};

export default async function HomePage() {
  const homeData = await serverGet('/home', { revalidate: 60 });
  return <HomeView initialData={homeData} />;
}
