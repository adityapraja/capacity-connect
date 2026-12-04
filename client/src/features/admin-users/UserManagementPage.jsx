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

const ROLE_FILTER_OPTIONS = [
  { value: 'trainee', label: 'Trainee' },
  { value: 'trainer', label: 'Trainer' },
  { value: 'admin', label: 'Admin' },
];

const STATUS_FILTER_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'suspended', label: 'Suspended' },
];

const STATUS_VARIANTS = {
  approved: 'success',
  pending: 'warning',
  rejected: 'danger',
  suspended: 'danger',
};

export function UserManagementPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const queryParams = {
    page,
    limit: 20,
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(roleFilter ? { role: roleFilter } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'users', queryParams],
    queryFn: () => adminUsersApi.list(queryParams),
  });

  const users = data?.data || [];
  const meta = data?.meta;

  const invalidateUsers = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
  };

  const roleMutation = useMutation({
    mutationFn: ({ id, role }) => adminUsersApi.changeRole(id, role),
    onSuccess: () => {
      toast.success('Role updated', 'User permissions updated and active sessions revoked.');
      invalidateUsers();
    },
    onError: err => {
      toast.error('Role update failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => adminUsersApi.changeStatus(id, status),
    onSuccess: () => {
      toast.success('Status updated');
      invalidateUsers();
    },
    onError: err => {
      toast.error('Status update failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: id => adminUsersApi.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.info('User removed');
      invalidateUsers();
    },
    onError: err => {
      toast.error('Delete failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const columns = [
    {
      key: 'name',
      header: 'User',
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
      key: 'role',
      header: 'Role',
      render: row => (
        <Select
          aria-label={`Change role for ${row.name}`}
          placeholder=""
          options={ROLE_FILTER_OPTIONS}
          value={row.role}
          disabled={roleMutation.isPending}
          onChange={e => roleMutation.mutate({ id: row.id, role: e.target.value })}
          className="min-w-[115px] py-1.5"
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: row => (
        <Badge variant={STATUS_VARIANTS[row.status] || 'neutral'} className="capitalize">
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: row => (
        <div className="flex justify-end gap-2">
          {row.status === 'approved' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => statusMutation.mutate({ id: row.id, status: 'suspended' })}
            >
              Suspend
            </Button>
          )}
          {row.status === 'suspended' && (
            <Button
              size="sm"
              onClick={() => statusMutation.mutate({ id: row.id, status: 'approved' })}
            >
              Reactivate
            </Button>
          )}
          <Button size="sm" variant="danger" onClick={() => setDeleteTarget(row)}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Users & Roles</h1>
          <p className="text-sm text-ink-muted">
            Search users, update roles, suspend accounts, or review pending signups.
          </p>
        </div>
        <Link
          to="/admin/users/pending"
          className="rounded-control bg-primary-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          Pending approvals
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          label="Search"
          placeholder="Search name or email..."
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Role"
          placeholder="All roles"
          options={ROLE_FILTER_OPTIONS}
          value={roleFilter}
          onChange={e => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Status"
          placeholder="All statuses"
          options={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onChange={e => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load users.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={users}
        loading={isLoading}
        emptyTitle="No matching users"
        emptyDescription="Try clearing your search or status filter."
      />

      {meta && <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />}

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.name || 'user'}?`}
        description="This soft-deletes the account and revokes active sessions."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              Delete user
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-muted">
          Account <strong>{deleteTarget?.email}</strong> will no longer be able to sign in.
        </p>
      </Modal>
    </div>
  );
}

export default UserManagementPage;
