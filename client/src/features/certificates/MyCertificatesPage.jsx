'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, Download, Eye } from 'lucide-react';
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
} from '@/components';
import { certificatesApi } from './api';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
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

  const rawData = query.data?.data;
  const data = Array.isArray(rawData) ? rawData : rawData?.items || [];
  const meta = query.data?.meta || rawData?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 };

  const handleDownload = async certificate => {
    const certId = certificate.id || certificate._id;
    setDownloading(certId);
    try {
      const res = await certificatesApi.getDownloadUrl(certId);
      const downloadUrl = res?.data?.downloadUrl ?? res?.downloadUrl;
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = `${certificate.certificateNo}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      toast.success('Download Started', 'Your certificate PDF is downloading.');
    } catch (err) {
      toast.error(
        'Download Failed',
        err.response?.data?.error?.message ||
          'We could not generate your certificate download link. Please try again.'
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
      <Card role="status" aria-label="Loading your certificates">
        <CardContent className="py-8">
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <EmptyState
        title="Unable to load certificates"
        description="Something went wrong while fetching your earned certificates."
        action={
          <Button onClick={() => query.refetch()} className="min-h-[44px]">
            Try Again
          </Button>
        }
      />
    );
  }

  const columns = [
    {
      key: 'certificateNo',
      header: 'Certificate',
      render: cert => (
        <div className="flex items-center gap-3">
          <div className="shrink-0 rounded-control bg-primary-50 p-2 text-primary-700">
            <Award className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-medium text-ink">{cert.certificateNo}</p>
            <p className="text-xs text-ink-muted">{cert.course?.title || 'Unknown Course'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      render: cert => <span className="text-ink-muted">{cert.course?.title || '—'}</span>,
    },
    {
      key: 'issuedAt',
      header: 'Issued',
      render: cert => <span className="text-ink-muted">{formatDate(cert.issuedAt)}</span>,
    },
    {
      key: 'scorePercent',
      header: 'Score',
      align: 'right',
      render: cert => (
        <span className="font-medium tabular-nums">
          {cert.scorePercent !== null && cert.scorePercent !== undefined
            ? `${cert.scorePercent.toFixed(1)}%`
            : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: cert => (
        <Badge variant={cert.revokedAt ? 'danger' : 'success'}>
          {cert.revokedAt ? 'Revoked' : 'Valid'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: cert => {
        const certId = cert.id || cert._id;
        return (
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDownload(cert)}
              disabled={downloading === certId}
              leftIcon={<Download className="h-4 w-4" />}
            >
              {downloading === certId ? 'Downloading...' : 'Download'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleVerify(cert)}
              leftIcon={<Eye className="h-4 w-4" />}
            >
              Verify
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">My Certificates</h1>
        <p className="text-sm text-ink-muted">
          View, download, and verify your earned certificates
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Certificates</CardTitle>
          <CardDescription>Total earned: {meta.total}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.length === 0 ? (
            <EmptyState
              title="No certificates yet"
              description="Complete an enrolled course and pass all assessments to earn your first certificate."
              icon={<Award className="h-8 w-8" aria-hidden="true" />}
              action={
                <Link href="/trainee/courses">
                  <Button className="min-h-[44px]">Browse Courses</Button>
                </Link>
              }
            />
          ) : (
            <>
              {/* Mobile stacked card layout */}
              <div className="space-y-3 md:hidden" role="list" aria-label="Earned certificates">
                {data.map(certificate => {
                  const certId = certificate.id || certificate._id;
                  return (
                    <Card key={certId} role="listitem" className="border border-surface-border">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="shrink-0 rounded-control bg-primary-50 p-2 text-primary-700">
                              <Award className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">
                                {certificate.certificateNo}
                              </p>
                              <p className="truncate text-sm text-ink-muted">
                                {certificate.course?.title || 'Unknown Course'}
                              </p>
                            </div>
                          </div>
                          <Badge variant={certificate.revokedAt ? 'danger' : 'success'}>
                            {certificate.revokedAt ? 'Revoked' : 'Valid'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-control bg-surface-subtle p-2.5 text-xs text-ink-muted">
                          <div>
                            <span className="block">Issued</span>
                            <span className="font-medium text-ink">
                              {formatDate(certificate.issuedAt)}
                            </span>
                          </div>
                          <div>
                            <span className="block">Score</span>
                            <span className="font-medium tabular-nums text-ink">
                              {certificate.scorePercent !== null &&
                              certificate.scorePercent !== undefined
                                ? `${certificate.scorePercent.toFixed(1)}%`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 pt-1">
                          <Button
                            variant="primary"
                            onClick={() => handleDownload(certificate)}
                            disabled={downloading === certId}
                            leftIcon={<Download className="h-4 w-4" />}
                            className="min-h-[44px] w-full"
                          >
                            {downloading === certId ? 'Downloading...' : 'Download PDF'}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => handleVerify(certificate)}
                            leftIcon={<Eye className="h-4 w-4" />}
                            className="min-h-[44px] w-full"
                          >
                            Verify Details
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Desktop table layout */}
              <div className="hidden md:block">
                <Table
                  columns={columns}
                  data={data}
                  keyField="id"
                  stickyHeader
                  ariaLabel="My certificates table"
                />
              </div>

              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                limit={meta.limit}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Responsive Certificate Verification Modal */}
      {viewingCertificate && (
        <Modal
          isOpen
          onClose={closeModal}
          size="lg"
          title="Certificate Verification"
          footer={
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={closeModal}
                className="min-h-[44px] w-full sm:w-auto"
              >
                Close
              </Button>
              <Button
                onClick={() => handleDownload(viewingCertificate)}
                disabled={downloading === (viewingCertificate.id || viewingCertificate._id)}
                leftIcon={<Download className="h-4 w-4" />}
                className="min-h-[44px] w-full sm:w-auto"
              >
                Download PDF
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="rounded-card border border-primary-200 bg-primary-50 p-4">
              <div className="flex items-center gap-3">
                <div className="shrink-0 rounded-control bg-primary-100 p-2 text-primary-700">
                  <Award className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold text-ink">
                    {viewingCertificate.certificateNo}
                  </p>
                  <p className="truncate text-sm text-ink-muted">
                    {viewingCertificate.course?.title || 'Unknown Course'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-control bg-surface-subtle p-3">
                <p className="text-xs text-ink-muted">Course</p>
                <p className="font-medium text-ink">{viewingCertificate.course?.title || '—'}</p>
              </div>
              <div className="rounded-control bg-surface-subtle p-3">
                <p className="text-xs text-ink-muted">Issued Date</p>
                <p className="font-medium text-ink">{formatDate(viewingCertificate.issuedAt)}</p>
              </div>
              <div className="rounded-control bg-surface-subtle p-3">
                <p className="text-xs text-ink-muted">Score</p>
                <p className="font-medium tabular-nums text-ink">
                  {viewingCertificate.scorePercent !== null &&
                  viewingCertificate.scorePercent !== undefined
                    ? `${viewingCertificate.scorePercent.toFixed(1)}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-control bg-surface-subtle p-3">
                <p className="text-xs text-ink-muted">Verification Code</p>
                <p className="font-mono font-medium text-ink">
                  {viewingCertificate.verificationCode}
                </p>
              </div>
              <div className="flex items-center justify-between rounded-control bg-surface-subtle p-3 sm:col-span-2">
                <span className="text-xs text-ink-muted">Status</span>
                <Badge variant={viewingCertificate.revokedAt ? 'danger' : 'success'}>
                  {viewingCertificate.revokedAt ? 'Revoked' : 'Valid'}
                </Badge>
              </div>
            </div>

            <div className="rounded-control border border-success-200 bg-success-50 p-3.5">
              <p className="text-xs text-success-900">
                <strong>Public Verification Link:</strong>
                <span className="mt-1 block break-all font-mono">
                  {typeof window !== 'undefined'
                    ? `${window.location.origin}/certificates/verify/${viewingCertificate.verificationCode}`
                    : `/certificates/verify/${viewingCertificate.verificationCode}`}
                </span>
              </p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default MyCertificatesPage;
