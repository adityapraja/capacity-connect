import { Suspense } from 'react';
import { SkeletonCard } from '@/components';
import { verifyCertificateByCode } from '@/lib/data/public';
import { CertificateVerificationView } from '@/features/certificates';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Verify Certificate',
  description: 'Verify the authenticity of a Capacity Connect training certificate.',
};

async function CertificateVerifyCodeStream({ params }) {
  const { code: rawCode } = await params;
  const code = String(rawCode || '')
    .trim()
    .toUpperCase();
  let initialResult = null;
  if (code) {
    const res = await verifyCertificateByCode(code);
    if (res.ok && res.data) {
      initialResult = res.data;
    }
  }

  return <CertificateVerificationView initialCode={code} initialResult={initialResult} />;
}

export default function CertificateVerifyCodeRoute({ params }) {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <CertificateVerifyCodeStream params={params} />
    </Suspense>
  );
}
