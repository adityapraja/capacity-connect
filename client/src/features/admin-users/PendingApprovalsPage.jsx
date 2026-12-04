import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Input,
  Modal,
  Pagination,
  Select,
  Table,
  useToast,
} from '../../components/index.js';
import { adminUsersApi } from './api.js';

const ROLE_OPTIONS = [
  { value: 'trainee', label: 'Trainee' },
  { value: 'trainer', label: 'Trainer' },
  { value: 'admin', label: 'Admin' },
];

export function PendingApprovalsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [roleOverrides, setRoleOverrides] = useState({});
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'users', 'pending', page],
    queryFn: () => adminUsersApi.listPending({ page, limit: 20 }),
  });

  const users = data?.data || [];
  const meta = data?.meta;

  const invalidateUsers = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
  };

  const approveMutation = useMutation({
    mutationFn: ({ id, role }) => adminUsersApi.approve(id, role ? { role } : {}),
    onSuccess: () => {
      toast.success('User approved', 'Account is now active and email sent.');
      invalidateUsers();
    },
    onError: err => {
      toast.error('Approval failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const bulkApproveMutation = useMutation({
    mutationFn: ids => adminUsersApi.bulkApprove(ids),
    onSuccess: res => {
      setSelectedIds([]);
      toast.success(
        'Users approved',
        `${res?.data?.approvedCount ?? selectedIds.length} account(s) approved.`
      );
      invalidateUsers();
    },
    onError: err => {
      toast.error('Bulk approval failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }) => adminUsersApi.reject(id, reason ? { reason } : {}),
    onSuccess: () => {
      setRejectTarget(null);
      setRejectReason('');
      toast.info('User rejected', 'Rejection email sent.');
      invalidateUsers();
    },
    onError: err => {
      toast.error('Rejection failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const toggleSelect = id => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const columns = [
    {
      key: 'select',
      header: 'Select',
      render: row => (
        <input
          type="checkbox"
          aria-label={`Select ${row.name}`}
          checked={selectedIds.includes(row.id)}
          onChange={() => toggleSelect(row.id)}
          className="h-4 w-4 rounded border-surface-border text-primary-600 focus:ring-primary-600"
        />
      ),
    },
    {
      key: 'name',
      header: 'Applicant',
      render: row => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          <p className="text-xs text-ink-muted">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'organization',
      header: 'Organization',
      render: row => row.organization || '—',
    },
    {
      key: 'requestedRole',
      header: 'Requested Role',
      render: row => (
        <Badge variant="neutral" className="capitalize">
          {row.requestedRole || row.role || 'trainee'}
        </Badge>
      ),
    },
    {
      key: 'assignRole',
      header: 'Approve As',
      render: row => (
        <Select
          aria-label={`Role for ${row.name}`}
          placeholder=""
          options={ROLE_OPTIONS}
          value={roleOverrides[row.id] || row.requestedRole || row.role || 'trainee'}
          onChange={e => setRoleOverrides(prev => ({ ...prev, [row.id]: e.target.value }))}
          className="min-w-[120px] py-1.5"
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: row => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            loading={approveMutation.isPending && approveMutation.variables?.id === row.id}
            onClick={() =>
              approveMutation.mutate({
                id: row.id,
                role: roleOverrides[row.id] || row.requestedRole || row.role,
              })
            }
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setRejectTarget(row);
              setRejectReason('');
            }}
          >
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Pending Approvals</h1>
          <p className="text-sm text-ink-muted">
            Review new registrations before granting portal access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <Button
              loading={bulkApproveMutation.isPending}
              onClick={() => bulkApproveMutation.mutate(selectedIds)}
            >
              Approve selected ({selectedIds.length})
            </Button>
          )}
          <Link
            to="/admin/users"
            className="rounded-control border border-surface-border bg-surface px-3 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            All users
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load pending registrations.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={users}
        loading={isLoading}
        emptyTitle="No pending registrations"
        emptyDescription="All user registration requests have been reviewed."
      />

      {meta && <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />}

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.name || 'registration'}`}
        description="Optionally provide a reason to include in the notification email."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={rejectMutation.isPending}
              onClick={() =>
                rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason.trim() })
              }
            >
              Confirm reject
            </Button>
          </div>
        }
      >
        <Input
          label="Rejection reason"
          placeholder="e.g. Unrecognized organization"
          value={rejectReason}
          onChange={e => setRejectReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}

export default PendingApprovalsPage;
