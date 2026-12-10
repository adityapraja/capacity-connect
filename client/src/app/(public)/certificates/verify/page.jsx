import { Suspense } from 'react';
import { serverFetchJson } from '@/lib/serverApi';
import { SkeletonCard } from '@/components';
import { CertificateVerificationView } from '@/features/certificates';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Verify Certificate',
  description: 'Verify the authenticity of a Capacity Connect training certificate.',
};

export default async function CertificateVerifyRoute({ searchParams }) {
  const sp = (await searchParams) || {};
  const code = typeof sp.code === 'string' ? sp.code.trim().toUpperCase() : '';
  let initialResult = null;
  if (code) {
    const res = await serverFetchJson(`/certificates/verify/${encodeURIComponent(code)}`, {
      cache: 'no-store',
    });
    if (res.ok && res.data) {
      initialResult = res.data;
    }
  }

  return (
    <Suspense fallback={<SkeletonCard />}>
      <CertificateVerificationView initialCode={code} initialResult={initialResult} />
    </Suspense>
  );
}
