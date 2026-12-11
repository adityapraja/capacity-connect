import { Suspense } from 'react';
import { SkeletonCard } from '@/components';
import { verifyCertificateByCode } from '@/lib/data/public';
import { CertificateVerificationView } from '@/features/certificates';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Verify Certificate',
  description: 'Verify the authenticity of a Capacity Connect training certificate.',
};

async function CertificateVerifyStream({ searchParams }) {
  const sp = (await searchParams) || {};
  const code = typeof sp.code === 'string' ? sp.code.trim().toUpperCase() : '';
  let initialResult = null;
  if (code) {
    try {
      const res = await verifyCertificateByCode(code);
      if (res.ok && res.data) {
        initialResult = res.data;
      }
    } catch (error) {
      console.warn('Certificate verify page: Could not fetch verification result', error.message);
      initialResult = null;
    }
  }

  return <CertificateVerificationView initialCode={code} initialResult={initialResult} />;
}

export default function CertificateVerifyRoute({ searchParams }) {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <CertificateVerifyStream searchParams={searchParams} />
    </Suspense>
  );
}
