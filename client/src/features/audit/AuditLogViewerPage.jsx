'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Search, ShieldCheck } from 'lucide-react';
import { Badge, Button, Input, Modal, Pagination, Select, Table } from '@/components';
import { auditApi } from './api';

const ENTITY_OPTIONS = [
  { value: 'course', label: 'Course' },
  { value: 'subject', label: 'Subject' },
  { value: 'library_item', label: 'Library item' },
  { value: 'announcement', label: 'Announcement' },
  { value: 'competency', label: 'Competency' },
  { value: 'user', label: 'User' },
  { value: 'enrollment', label: 'Enrollment' },
];

function formatTimestamp(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'UTC',
  });
}

function getActionVariant(action = '') {
  if (action.includes('delete') || action.includes('deactivate')) return 'danger';
  if (action.includes('create')) return 'success';
  if (action.includes('update') || action.includes('verify')) return 'primary';
  return 'neutral';
}

export function AuditLogViewerPage() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const queryParams = {
    page,
    limit: 20,
    ...(actionFilter.trim() ? { action: actionFilter.trim() } : {}),
    ...(entityTypeFilter ? { entityType: entityTypeFilter } : {}),
    ...(fromDate ? { from: new Date(fromDate).toISOString() } : {}),
    ...(toDate ? { to: new Date(`${toDate}T23:59:59.999Z`).toISOString() } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs', queryParams],
    queryFn: () => auditApi.list(queryParams),
  });

  const logs = data?.data || [];
  const meta = data?.meta;
  const hasFilters = Boolean(actionFilter.trim() || entityTypeFilter || fromDate || toDate);

  const columns = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: row => (
        <span className="text-xs text-ink-muted">{formatTimestamp(row.createdAt)}</span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: row => (
        <div>
          <div className="font-medium text-ink">{row.actor?.name || 'System / Deleted'}</div>
          <div className="text-xs text-ink-subtle">{row.actor?.email || row.actor || '—'}</div>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: row => <Badge variant={getActionVariant(row.action)}>{row.action}</Badge>,
    },
    {
      key: 'entityType',
      header: 'Entity',
      render: row => (
        <div className="text-xs">
          <span className="font-medium text-ink">{row.entityType}</span>
          <div className="font-mono text-[11px] text-ink-subtle">{row.entityId}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Snapshot',
      align: 'right',
      render: row => (
        <Button
          size="sm"
          variant="ghost"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => setSelectedLog(row)}
        >
          View diff
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
            <ShieldCheck className="h-6 w-6 text-primary-700" aria-hidden="true" />
            Audit Logs
          </h1>
          <p className="text-sm text-ink-muted">
            Immutable trail of administrative mutations across courses, subjects, library, and
            announcements.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          label="Action"
          placeholder="e.g. announcement.create"
          leftAddon={<Search className="h-4 w-4" />}
          value={actionFilter}
          onChange={e => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Entity type"
          placeholder="All entities"
          options={ENTITY_OPTIONS}
          value={entityTypeFilter}
          onChange={e => {
            setEntityTypeFilter(e.target.value);
            setPage(1);
          }}
        />
        <Input
          label="From date"
          type="date"
          value={fromDate}
          onChange={e => {
            setFromDate(e.target.value);
            setPage(1);
          }}
        />
        <Input
          label="To date"
          type="date"
          value={toDate}
          onChange={e => {
            setToDate(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {hasFilters && (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setActionFilter('');
              setEntityTypeFilter('');
              setFromDate('');
              setToDate('');
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load audit logs.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={logs}
        loading={isLoading}
        emptyTitle="No matching audit events"
        emptyDescription="Admin mutations and changes will appear here chronologically."
      />

      {meta && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.limit}
          onPageChange={setPage}
        />
      )}

      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        size="lg"
        title={`Audit Snapshot: ${selectedLog?.action || ''}`}
        description={
          selectedLog
            ? `${selectedLog.entityType} (${selectedLog.entityId}) · ${formatTimestamp(selectedLog.createdAt)}`
            : ''
        }
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          </div>
        }
      >
        {selectedLog && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 text-xs text-ink-muted sm:grid-cols-3">
              <div>
                <span className="font-semibold text-ink">Actor: </span>
                {selectedLog.actor?.name || 'System'}
              </div>
              <div>
                <span className="font-semibold text-ink">IP: </span>
                {selectedLog.ip || '—'}
              </div>
              <div>
                <span className="font-semibold text-ink">Request ID: </span>
                <span className="font-mono">{selectedLog.requestId || '—'}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Before
                </h3>
                <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-control border border-surface-border bg-surface-subtle p-3 font-mono text-xs text-ink">
                  {selectedLog.before ? JSON.stringify(selectedLog.before, null, 2) : 'null'}
                </pre>
              </div>
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  After
                </h3>
                <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-control border border-surface-border bg-surface-subtle p-3 font-mono text-xs text-ink">
                  {selectedLog.after ? JSON.stringify(selectedLog.after, null, 2) : 'null'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default AuditLogViewerPage;
