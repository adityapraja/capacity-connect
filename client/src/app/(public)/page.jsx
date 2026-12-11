import { HomeView } from '@/features/home';

export const revalidate = 3600;

export default async function HomePage() {
  // During build time, API might not be available. Use static content only.
  // The client-side component will fetch data on the client side.
  const homeData = {
    stats: { courses: 0, trainers: 0, learners: 0, certificates: 0 },
    pinnedAnnouncements: [],
    announcements: [],
    achievements: [],
    newContent: [],
    featuredCourses: [],
  };

  return <HomeView initialData={homeData} />;
}
