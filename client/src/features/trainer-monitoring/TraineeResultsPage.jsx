import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Pagination,
  Select,
  Table,
  useToast,
} from '../../components/index.js';
import { trainerMonitoringApi } from './api.js';

const STATUS_BADGE = {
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

export function TraineeResultsPage({ questionnaireId }) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const query = useQuery({
    queryKey: [
      'trainer-monitoring',
      'trainee-results',
      questionnaireId,
      { page, limit, status: statusFilter },
    ],
    queryFn: () =>
      trainerMonitoringApi.getTraineeResults(questionnaireId, {
        page,
        limit,
        status: statusFilter || undefined,
      }),
    enabled: !!questionnaireId,
  });

  const data = query.data?.data?.items || [];
  const meta = query.data?.data?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 };

  const handleExport = async () => {
    try {
      const blob = await trainerMonitoringApi.exportResults(questionnaireId);
      const filename = `questionnaire-${questionnaireId}-results.csv`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Exported', 'Results downloaded as CSV');
    } catch (err) {
      toast.error('Export Failed', err.response?.data?.error?.message || 'Could not download CSV');
    }
  };

  if (query.isLoading) {
    return (
      <Card className="mt-6">
        <CardContent>
          <div className="h-64 flex items-center justify-center text-muted">
            Loading trainee results...
          </div>
        </CardContent>
      </Card>
    );
  }

  const filteredData = data.filter(item => {
    if (search) {
      const traineeName = item.trainee?.name?.toLowerCase() || '';
      const traineeEmail = item.trainee?.email?.toLowerCase() || '';
      return (
        traineeName.includes(search.toLowerCase()) || traineeEmail.includes(search.toLowerCase())
      );
    }
    return true;
  });

  const renderRows = () => {
    if (filteredData.length === 0) {
      return (
        <tr>
          <td colSpan={7} className="text-center py-8 text-muted">
            No results found
          </td>
        </tr>
      );
    }
    return filteredData.map(item => (
      <tr key={item.id} className="border-b border-muted/50">
        <td className="py-3 px-4">
          <div>
            <p className="font-medium">{item.trainee?.name || 'Unknown'}</p>
            <p className="text-sm text-muted">{item.trainee?.email || ''}</p>
          </div>
        </td>
        <td className="py-3 px-4 text-muted">{item.attemptNo || 1}</td>
        <td className="py-3 px-4">
          <Badge variant={STATUS_BADGE[item.status]?.variant || 'outline'}>
            {STATUS_BADGE[item.status]?.label || item.status}
          </Badge>
        </td>
        <td className="py-3 px-4 font-medium">
          {item.score !== null && item.score !== undefined ? `${item.score.toFixed(1)}%` : '—'}
        </td>
        <td className="py-3 px-4">
          <Badge variant={item.passed ? 'success' : 'danger'}>
            {item.passed ? 'Pass' : 'Fail'}
          </Badge>
        </td>
        <td className="py-3 px-4 text-muted">{formatDate(item.startedAt)}</td>
        <td className="py-3 px-4 text-muted">{formatDate(item.submittedAt)}</td>
      </tr>
    ));
  };

  if (query.isLoading) {
    return (
      <Card className="mt-6">
        <CardContent>
          <div className="h-64 flex items-center justify-center text-muted">
            Loading trainee results...
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-4">
        <div>
          <CardTitle>Trainee Results</CardTitle>
          <CardDescription>Detailed attempt results with export option</CardDescription>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Input
            placeholder="Search by name/email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-64"
          />
          <Select
            value={statusFilter}
            onValueChange={setStatusFilter}
            placeholder="Filter by status"
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'auto_submitted', label: 'Auto-Submitted' },
            ]}
          />
          <Button onClick={handleExport} icon={<Download className="w-4 h-4 mr-1" />}>
            Export CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <thead>
            <tr className="border-b border-muted">
              <th className="text-left py-3 px-4">Trainee</th>
              <th className="text-left py-3 px-4">Attempt #</th>
              <th className="text-left py-3 px-4">Status</th>
              <th className="text-left py-3 px-4">Score</th>
              <th className="text-left py-3 px-4">Result</th>
              <th className="text-left py-3 px-4">Started At</th>
              <th className="text-left py-3 px-4">Submitted At</th>
            </tr>
          </thead>
          <tbody>{renderRows()}</tbody>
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

export default TraineeResultsPage;
