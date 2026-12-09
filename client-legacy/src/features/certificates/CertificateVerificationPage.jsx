import { useState, useEffect, useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Award, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Button,
  useToast,
} from '../../components/index.js';
import { certificatesApi } from './api.js';

export function CertificateVerificationPage() {
  const toast = useToast();
  const { code: paramCode } = useParams();
  const [searchParams] = useSearchParams();
  const initialCode = paramCode || searchParams.get('code') || '';
  const [code, setCode] = useState(initialCode);
  const [validationError, setValidationError] = useState('');
  const [result, setResult] = useState(null);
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
    const urlCode = paramCode || searchParams.get('code');
    if (urlCode) {
      setCode(urlCode.toUpperCase());
      handleVerify(urlCode.trim().toUpperCase());
    }
  }, [paramCode, searchParams, handleVerify]);

  const handleSubmit = e => {
    e.preventDefault();
    const cleaned = code.trim();
    if (!cleaned) {
      setValidationError(
        'Please enter the 12-character verification code printed on the certificate.'
      );
      return;
    }
    handleVerify(cleaned);
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 p-3 bg-primary-100 rounded-full w-16 h-16 flex items-center justify-center">
            <Award className="w-8 h-8 text-primary-700" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl">Verify Certificate</CardTitle>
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
              className="text-center text-base sm:text-lg font-mono tracking-wider"
              maxLength={12}
              disabled={verifying}
              required
            />
            <Button
              type="submit"
              className="w-full min-h-[44px]"
              size="lg"
              disabled={verifying}
              loading={verifying}
            >
              {verifying ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" aria-hidden="true" />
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
                  <div className="text-center mb-4">
                    {result.valid ? (
                      <>
                        <CheckCircle2
                          className="w-12 h-12 text-success-700 mx-auto mb-3"
                          aria-hidden="true"
                        />
                        <h2 className="text-xl font-semibold text-success-800">
                          Certificate Valid
                        </h2>
                      </>
                    ) : (
                      <>
                        <AlertCircle
                          className="w-12 h-12 text-danger-700 mx-auto mb-3"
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
                        <div className="p-3 bg-surface-subtle rounded-control">
                          <p className="text-xs text-ink-muted">Certificate No.</p>
                          <p className="font-mono font-medium text-ink">
                            {result.certificate.certificateNo}
                          </p>
                        </div>
                        <div className="p-3 bg-surface-subtle rounded-control">
                          <p className="text-xs text-ink-muted">Verification Code</p>
                          <p className="font-mono font-medium text-ink">
                            {result.certificate.verificationCode}
                          </p>
                        </div>
                        <div className="p-3 bg-surface-subtle rounded-control">
                          <p className="text-xs text-ink-muted">Trainee</p>
                          <p className="font-medium text-ink">{result.certificate.traineeName}</p>
                        </div>
                        <div className="p-3 bg-surface-subtle rounded-control">
                          <p className="text-xs text-ink-muted">Course</p>
                          <p className="font-medium text-ink">{result.certificate.courseTitle}</p>
                        </div>
                        <div className="p-3 bg-surface-subtle rounded-control">
                          <p className="text-xs text-ink-muted">Issued Date</p>
                          <p className="font-medium text-ink">
                            {new Date(result.certificate.issuedAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </p>
                        </div>
                        <div className="p-3 bg-surface-subtle rounded-control">
                          <p className="text-xs text-ink-muted">Score</p>
                          <p className="font-medium text-ink tabular-nums">
                            {result.certificate.scorePercent
                              ? `${result.certificate.scorePercent.toFixed(1)}%`
                              : 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 p-3 bg-success-50 border border-success-200 rounded-control text-center">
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
                      <p className="text-xs text-ink-muted mt-1">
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

export default CertificateVerificationPage;
