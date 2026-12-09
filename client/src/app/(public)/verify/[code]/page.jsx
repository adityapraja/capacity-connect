import { redirect } from 'next/navigation';

export default async function LegacyVerifyAliasRoute({ params }) {
  const { code } = await params;
  redirect(`/certificates/verify/${encodeURIComponent(String(code || ''))}`);
}
