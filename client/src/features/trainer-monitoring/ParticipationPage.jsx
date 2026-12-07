import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Filter } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Pagination,
  Select,
  SkeletonCard,
  Table,
} from '../../components/index.js';
import { trainerMonitoringApi } from './api.js';

const STATUS_BADGE = {
  not_started: { variant: 'outline', label: 'Not Started' },
  in_progress: { variant: 'secondary', label: 'In Progress' },
  submitted: { variant: 'success', label: 'Submitted' },
  auto_submitted: { variant: 'warning', label: 'Auto-Submitted' },
};

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ParticipationPage({ questionnaireId }) {
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [statusFilter, setStatusFilter] = useState('');

  const query = useQuery({
    queryKey: [
      'trainer-monitoring',
      'participation',
      questionnaireId,
      { page, limit, status: statusFilter },
    ],
    queryFn: () =>
      trainerMonitoringApi.getParticipation(questionnaireId, {
        page,
        limit,
        status: statusFilter || undefined,
      }),
    enabled: !!questionnaireId,
  });

  const data = query.data?.data?.items || [];
  const meta = query.data?.data?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 };

  if (query.isLoading) {
    return (
      <Card className="mt-6">
        <CardContent>
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-4">
        <div>
          <CardTitle>Participation Overview</CardTitle>
          <CardDescription>Trainee participation status for this questionnaire</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={setStatusFilter}
            placeholder="Filter by status"
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'not_started', label: 'Not Started' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'auto_submitted', label: 'Auto-Submitted' },
            ]}
          />
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-6 mb-6 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted">Total Trainees</p>
              <p className="text-2xl font-bold">{meta.total}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted">Not Started</p>
              <p className="text-2xl font-bold text-muted">
                {data.filter(d => d.attemptStatus === 'not_started').length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted">In Progress</p>
              <p className="text-2xl font-bold text-secondary">
                {data.filter(d => d.attemptStatus === 'in_progress').length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted">Completed</p>
              <p className="text-2xl font-bold text-success">
                {data.filter(d => ['submitted', 'auto_submitted'].includes(d.attemptStatus)).length}
              </p>
            </CardContent>
          </Card>
        </div>

        <Table>
          <thead>
            <tr className="border-b border-muted">
              <th className="text-left py-3 px-4">Trainee</th>
              <th className="text-left py-3 px-4">Enrollment Status</th>
              <th className="text-left py-3 px-4">
                <div className="flex items-center gap-2">
                  Attempt Status
                  <Filter className="w-4 h-4 opacity-50" />
                </div>
              </th>
              <th className="text-left py-3 px-4">Score</th>
              <th className="text-left py-3 px-4">Started At</th>
              <th className="text-left py-3 px-4">Submitted At</th>
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-8 text-muted">
                  No participants found
                </td>
              </tr>
            ) : (
              data.map(item => (
                <tr
                  key={item.trainee?.id || item.trainee?._id}
                  className="border-b border-muted/50"
                >
                  <td className="py-3 px-4">
                    <div>
                      <p className="font-medium">{item.trainee?.name || 'Unknown'}</p>
                      <p className="text-sm text-muted">{item.trainee?.email || ''}</p>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant={item.enrollmentStatus === 'completed' ? 'success' : 'outline'}>
                      {item.enrollmentStatus}
                    </Badge>
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant={STATUS_BADGE[item.attemptStatus]?.variant || 'outline'}>
                      {STATUS_BADGE[item.attemptStatus]?.label || item.attemptStatus}
                    </Badge>
                  </td>
                  <td className="py-3 px-4">
                    {item.score !== null && item.score !== undefined
                      ? `${item.score.toFixed(1)}%`
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-muted">{formatDate(item.startedAt)}</td>
                  <td className="py-3 px-4 text-muted">{formatDate(item.submittedAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </Table>

        <Pagination
          currentPage={meta.page}
          totalPages={meta.totalPages}
          onPageChange={setPage}
          showPageSize={false}
        />
      </CardContent>
    </Card>
  );
}

export default ParticipationPage;
