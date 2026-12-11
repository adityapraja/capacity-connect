import { Suspense } from 'react';
import { SkeletonCard } from '@/components';
import { getHomeData } from '@/lib/data/public';
import { HomeView } from '@/features/home';

export const revalidate = 60;

export const metadata = {
  title: 'Home',
  description:
    'Explore institutional capacity-building courses, training announcements, and learning milestones on Capacity Connect.',
};

async function HomeSection() {
  const homeData = await getHomeData();
  return <HomeView initialData={homeData} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <HomeSection />
    </Suspense>
  );
}
