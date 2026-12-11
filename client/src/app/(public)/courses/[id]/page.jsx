import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { SkeletonCard } from '@/components';
import { getPublicCourseById } from '@/lib/data/public';
import { CourseDetailView } from '@/features/courses';

export const revalidate = 60;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const res = await getPublicCourseById(id);
  if (!res.ok || !res.data) {
    return { title: 'Course Detail' };
  }
  const course = res.data;
  return {
    title: course.title,
    description: course.description?.slice(0, 160),
    openGraph: {
      title: `${course.title} | Capacity Connect`,
      description: course.description?.slice(0, 160),
      type: 'website',
    },
  };
}

async function CourseDetailStream({ params }) {
  const { id } = await params;
  const res = await getPublicCourseById(id);

  if (res.status === 404) {
    notFound();
  }

  const course = res.ok ? res.data : null;
  const jsonLd = course
    ? {
        '@context': 'https://schema.org',
        '@type': 'Course',
        name: course.title,
        description: course.description,
        provider: {
          '@type': 'Organization',
          name: 'Capacity Connect',
        },
        ...(course.subject?.name ? { about: course.subject.name } : {}),
        ...(course.level ? { educationalLevel: course.level } : {}),
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <CourseDetailView initialCourse={course} courseIdOrSlug={id} />
    </>
  );
}

export default function CourseDetailRoute({ params }) {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <CourseDetailStream params={params} />
    </Suspense>
  );
}
