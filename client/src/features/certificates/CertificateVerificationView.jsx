'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { CircleAlert, Award, CircleCheck, LoaderCircle } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from '@/components';
import { certificatesApi } from './api';

export function CertificateVerificationView({ initialCode = '', initialResult = null }) {
  const toast = useToast();
  const params = useParams();
  const searchParams = useSearchParams();
  const resolvedInitial = String(initialCode || params?.code || searchParams?.get('code') || '')
    .trim()
    .toUpperCase();

  const [code, setCode] = useState(resolvedInitial);
  const [validationError, setValidationError] = useState('');
  const [result, setResult] = useState(initialResult);
  const [verifying, setVerifying] = useState(false);

  const handleVerify = useCallback(
    async verificationCode => {
      setValidationError('');
      setVerifying(true);
      setResult(null);
      try {
        const res = await certificatesApi.verify(verificationCode);
        setResult(res?.data ?? res);
      } catch (err) {
        toast.error(
          'Verification Failed',
          err.response?.data?.error?.message ||
            'Could not verify this certificate right now. Please try again.'
        );
      } finally {
        setVerifying(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (resolvedInitial && !initialResult) {
      setCode(resolvedInitial);
      handleVerify(resolvedInitial);
    }
  }, [resolvedInitial, initialResult, handleVerify]);

  const handleSubmit = e => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      setValidationError(
        'Please enter the 12-character verification code printed on the certificate.'
      );
      return;
    }
    handleVerify(cleaned);
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary-100 p-3">
            <Award className="h-8 w-8 text-primary-700" aria-hidden="true" />
          </div>
          <CardTitle as="h1" className="text-2xl">
            Verify Certificate
          </CardTitle>
          <CardDescription>
            Enter the 12-character verification code to confirm a certificate&apos;s authenticity.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              id="certificate-code"
              label="Verification Code"
              value={code}
              onChange={e => {
                setCode(e.target.value.toUpperCase());
                if (validationError) setValidationError('');
              }}
              placeholder="e.g., A1B2C3D4E5F6"
              error={validationError}
              className="text-center font-mono text-base tracking-wider sm:text-lg"
              maxLength={12}
              disabled={verifying}
              required
            />
            <Button
              type="submit"
              className="min-h-[44px] w-full"
              size="lg"
              disabled={verifying}
              loading={verifying}
            >
              {verifying ? (
                <>
                  <LoaderCircle className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
                  Verifying...
                </>
              ) : (
                'Verify Certificate'
              )}
            </Button>
          </form>

          <div aria-live="polite">
            {result && (
              <Card
                className={`border-2 ${result.valid ? 'border-success-600' : 'border-danger-600'}`}
              >
                <CardContent className="pt-6">
                  <div className="mb-4 text-center">
                    {result.valid ? (
                      <>
                        <CircleCheck
                          className="mx-auto mb-3 h-12 w-12 text-success-700"
                          aria-hidden="true"
                        />
                        <h2 className="text-xl font-semibold text-success-800">
                          Certificate Valid
                        </h2>
                      </>
                    ) : (
                      <>
                        <CircleAlert
                          className="mx-auto mb-3 h-12 w-12 text-danger-700"
                          aria-hidden="true"
                        />
                        <h2 className="text-xl font-semibold text-danger-800">
                          Certificate Invalid
                        </h2>
                      </>
                    )}
                  </div>

                  {result.valid && result.certificate && (
                    <div className="space-y-3 text-left">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-control bg-surface-subtle p-3">
                          <p className="text-xs text-ink-muted">Certificate No.</p>
                          <p className="font-mono font-medium text-ink">
                            {result.certificate.certificateNo}
                          </p>
                        </div>
                        <div className="rounded-control bg-surface-subtle p-3">
                          <p className="text-xs text-ink-muted">Verification Code</p>
                          <p className="font-mono font-medium text-ink">
                            {result.certificate.verificationCode}
                          </p>
                        </div>
                        <div className="rounded-control bg-surface-subtle p-3">
                          <p className="text-xs text-ink-muted">Trainee</p>
                          <p className="font-medium text-ink">{result.certificate.traineeName}</p>
                        </div>
                        <div className="rounded-control bg-surface-subtle p-3">
                          <p className="text-xs text-ink-muted">Course</p>
                          <p className="font-medium text-ink">{result.certificate.courseTitle}</p>
                        </div>
                        <div className="rounded-control bg-surface-subtle p-3">
                          <p className="text-xs text-ink-muted">Issued Date</p>
                          <p className="font-medium text-ink">
                            {new Date(result.certificate.issuedAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                              timeZone: 'UTC',
                            })}
                          </p>
                        </div>
                        <div className="rounded-control bg-surface-subtle p-3">
                          <p className="text-xs text-ink-muted">Score</p>
                          <p className="font-medium text-ink tabular-nums">
                            {result.certificate.scorePercent
                              ? `${result.certificate.scorePercent.toFixed(1)}%`
                              : 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 rounded-control border border-success-200 bg-success-50 p-3 text-center">
                        <Badge variant="success" className="text-xs sm:text-sm">
                          This certificate is authentic and verifiable
                        </Badge>
                      </div>
                    </div>
                  )}

                  {!result.valid && (
                    <div className="text-center text-danger-800">
                      <p className="font-medium">
                        {result.reason || 'Certificate not found or has been revoked'}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        Check that the 12-character code matches your certificate exactly.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default CertificateVerificationView;
