import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [result, setResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const handleVerify = useCallback(
    async verificationCode => {
      setVerifying(true);
      setResult(null);
      try {
        const result = await certificatesApi.verify(verificationCode);
        setResult(result);
      } catch (err) {
        toast.error(
          'Verification Failed',
          err.response?.data?.error?.message || 'Could not verify certificate'
        );
      } finally {
        setVerifying(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    const urlCode = searchParams.get('code');
    if (urlCode) {
      setCode(urlCode);
      handleVerify(urlCode);
    }
  }, [searchParams, handleVerify]);

  const handleSubmit = e => {
    e.preventDefault();
    if (code.trim()) {
      handleVerify(code.trim());
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 p-3 bg-primary-100 rounded-full w-16 h-16 flex items-center justify-center">
            <Award className="w-8 h-8 text-primary-600" />
          </div>
          <CardTitle className="text-2xl">Verify Certificate</CardTitle>
          <CardDescription>
            Enter a verification code to check the validity of a certificate
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="code" className="block text-sm font-medium text-muted mb-2">
                Verification Code
              </label>
              <Input
                id="code"
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                placeholder="Enter verification code (e.g., A1B2C3D4E5F6)"
                className="text-center text-lg font-mono tracking-wider"
                maxLength={12}
                disabled={verifying}
              />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={verifying}>
              {verifying ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Verifying...
                </>
              ) : (
                'Verify Certificate'
              )}
            </Button>
          </form>

          {result && (
            <Card className={`border-2 ${result.valid ? 'border-success' : 'border-danger'}`}>
              <CardContent className="pt-6">
                <div className="text-center mb-4">
                  {result.valid ? (
                    <>
                      <CheckCircle2 className="w-12 h-12 text-success mx-auto mb-3" />
                      <h3 className="text-xl font-semibold text-success">Certificate Valid</h3>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-12 h-12 text-danger mx-auto mb-3" />
                      <h3 className="text-xl font-semibold text-danger">Certificate Invalid</h3>
                    </>
                  )}
                </div>

                {result.valid && result.certificate && (
                  <div className="space-y-3 text-left">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted">Certificate No.</p>
                        <p className="font-mono font-medium">{result.certificate.certificateNo}</p>
                      </div>
                      <div className="p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted">Verification Code</p>
                        <p className="font-mono font-medium">
                          {result.certificate.verificationCode}
                        </p>
                      </div>
                      <div className="p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted">Trainee</p>
                        <p className="font-medium">{result.certificate.traineeName}</p>
                      </div>
                      <div className="p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted">Course</p>
                        <p className="font-medium">{result.certificate.courseTitle}</p>
                      </div>
                      <div className="p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted">Issued Date</p>
                        <p className="font-medium">
                          {new Date(result.certificate.issuedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      <div className="p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted">Score</p>
                        <p className="font-medium">
                          {result.certificate.scorePercent
                            ? `${result.certificate.scorePercent.toFixed(1)}%`
                            : 'N/A'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg text-center">
                      <Badge variant="success" className="text-sm">
                        This certificate is authentic and verifiable
                      </Badge>
                    </div>
                  </div>
                )}

                {!result.valid && (
                  <div className="text-center text-danger">
                    <p className="font-medium">
                      {result.reason || 'Certificate not found or has been revoked'}
                    </p>
                    <p className="text-sm text-muted mt-1">
                      The verification code may be incorrect or the certificate has been revoked.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default CertificateVerificationPage;
