import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Eye, Award } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  Pagination,
  SkeletonCard,
  Table,
  useToast,
} from '../../components/index.js';
import { certificatesApi } from './api.js';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function MyCertificatesPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [viewingCertificate, setViewingCertificate] = useState(null);
  const [downloading, setDownloading] = useState(null);

  const query = useQuery({
    queryKey: ['certificates', 'mine', { page, limit }],
    queryFn: () => certificatesApi.listMine({ page, limit }),
  });

  const data = query.data?.data?.items || [];
  const meta = query.data?.data?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 };

  const handleDownload = async certificate => {
    setDownloading(certificate.id);
    try {
      const {
        data: { downloadUrl },
      } = await certificatesApi.getDownloadUrl(certificate.id);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = `${certificate.certificateNo}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      toast.success('Download Started', 'Your certificate PDF is downloading');
    } catch (err) {
      toast.error(
        'Download Failed',
        err.response?.data?.error?.message || 'Could not download certificate'
      );
    } finally {
      setDownloading(null);
    }
  };

  const handleVerify = certificate => {
    setViewingCertificate(certificate);
  };

  const closeModal = () => setViewingCertificate(null);

  if (query.isLoading) {
    return (
      <Card>
        <CardContent className="py-8">
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">My Certificates</h1>
        <p className="text-muted">View, download, and verify your earned certificates</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Certificates</CardTitle>
          <CardDescription>Total earned: {meta.total}</CardDescription>
        </CardHeader>
        <CardContent>
          {data.length === 0 ? (
            <EmptyState
              title="No certificates yet"
              description="Complete courses and pass all assessments to earn certificates"
              icon={<Award className="w-12 h-12" />}
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr className="border-b border-muted">
                    <th className="text-left py-3 px-4">Certificate</th>
                    <th className="text-left py-3 px-4">Course</th>
                    <th className="text-left py-3 px-4">Issued</th>
                    <th className="text-left py-3 px-4">Score</th>
                    <th className="text-left py-3 px-4">Status</th>
                    <th className="text-right py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map(certificate => (
                    <tr key={certificate.id} className="border-b border-muted/50 hover:bg-muted/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary-50 rounded-lg text-primary-600">
                            <Award className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-medium">{certificate.certificateNo}</p>
                            <p className="text-sm text-muted">
                              {certificate.course?.title || 'Unknown Course'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted">{certificate.course?.title || '—'}</td>
                      <td className="py-3 px-4 text-muted">{formatDate(certificate.issuedAt)}</td>
                      <td className="py-3 px-4 font-medium">
                        {certificate.scorePercent !== null && certificate.scorePercent !== undefined
                          ? `${certificate.scorePercent.toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={certificate.revokedAt ? 'danger' : 'success'}>
                          {certificate.revokedAt ? 'Revoked' : 'Valid'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDownload(certificate)}
                            disabled={downloading === certificate.id}
                          >
                            <Download className="w-4 h-4 mr-1" />
                            {downloading === certificate.id ? 'Downloading...' : 'Download'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleVerify(certificate)}
                            icon={<Eye className="w-4 h-4 mr-1" />}
                          >
                            Verify
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>

              <Pagination
                currentPage={meta.page}
                totalPages={meta.totalPages}
                onPageChange={setPage}
                showPageSize={false}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Certificate Verification Modal */}
      {viewingCertificate && (
        <Modal isOpen onClose={closeModal} size="lg" title="Certificate Verification">
          <div className="space-y-4">
            <div className="p-4 bg-primary-50 rounded-lg border border-primary-200">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary-100 rounded-lg text-primary-600">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-semibold text-lg">{viewingCertificate.certificateNo}</p>
                  <p className="text-sm text-muted">
                    {viewingCertificate.course?.title || 'Unknown Course'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted">Trainee</p>
                <p className="font-medium">{viewingCertificate.trainee?.name || '—'}</p>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted">Course</p>
                <p className="font-medium">{viewingCertificate.course?.title || '—'}</p>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted">Issued Date</p>
                <p className="font-medium">{formatDate(viewingCertificate.issuedAt)}</p>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted">Score</p>
                <p className="font-medium">
                  {viewingCertificate.scorePercent
                    ? `${viewingCertificate.scorePercent.toFixed(1)}%`
                    : '—'}
                </p>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted">Verification Code</p>
                <p className="font-mono font-medium">{viewingCertificate.verificationCode}</p>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted">Status</p>
                <p className="font-medium">
                  <Badge variant={viewingCertificate.revokedAt ? 'danger' : 'success'}>
                    {viewingCertificate.revokedAt ? 'Revoked' : 'Valid'}
                  </Badge>
                </p>
              </div>
            </div>

            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-sm text-green-800">
                <strong>Verification URL:</strong>{' '}
                <span className="font-mono text-xs block mt-1 truncate">
                  {typeof window !== 'undefined'
                    ? `${window.location.origin}/certificates/verify/${viewingCertificate.verificationCode}`
                    : `/certificates/verify/${viewingCertificate.verificationCode}`}
                </span>
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button variant="outline" onClick={closeModal}>
                Close
              </Button>
              <Button
                onClick={() => handleDownload(viewingCertificate)}
                disabled={downloading === viewingCertificate.id}
              >
                <Download className="w-4 h-4 mr-1" />
                Download PDF
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default MyCertificatesPage;
