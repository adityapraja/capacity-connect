import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { SkeletonCard } from '@/components';
import { CourseDetailView } from '@/features/courses';
import { getPublicCourseById } from '@/lib/data/public';

export const revalidate = 60;

export async function generateMetadata({ params }) {
  const { id } = await params;
  let course = null;
  try {
    const res = await getPublicCourseById(id);
    if (res.ok && res.data) {
      course = res.data;
    }
  } catch (error) {
    console.warn('Course metadata generation: Could not fetch course', error.message);
  }

  if (!course) {
    return { title: 'Course Detail' };
  }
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
  let course = null;
  try {
    const res = await getPublicCourseById(id);
    if (res.ok && res.data) {
      course = res.data;
    }
  } catch (error) {
    console.warn('Course detail page: Could not fetch course', error.message);
  }

  if (!course) {
    notFound();
  }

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
