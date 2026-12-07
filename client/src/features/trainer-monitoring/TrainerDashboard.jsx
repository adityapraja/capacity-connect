import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Users, Award, Activity, Download } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  SkeletonCard,
  Table,
  useToast,
} from '../../components/index.js';
import { trainerMonitoringApi } from './api.js';
import { ParticipationPage } from './ParticipationPage.jsx';
import { PerformancePage } from './PerformancePage.jsx';

function formatNumber(num) {
  if (num === null || num === undefined) return '—';
  return Number(num).toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

export function TrainerDashboard() {
  const toast = useToast();
  const navigate = useNavigate();
  const [selectedQuestionnaireId, setSelectedQuestionnaireId] = useState(null);

  const summaryQuery = useQuery({
    queryKey: ['trainer-monitoring', 'summary'],
    queryFn: () => trainerMonitoringApi.getDashboardSummary(),
  });

  const summary = summaryQuery.data?.data || {};
  const questionnaires = summary.questionnaires || [];

  const kpiCards = [
    {
      label: 'Assigned Courses',
      value: summary.courses || 0,
      icon: BookOpen,
    },
    {
      label: 'Enrolled Trainees',
      value: summary.trainees || 0,
      icon: Users,
    },
    {
      label: 'Published Assessments',
      value: summary.publishedQuestionnaires || 0,
      sub: `${summary.pendingQuestionnaires || 0} draft`,
      icon: Award,
    },
    {
      label: 'Average Score',
      value: `${formatNumber(summary.avgScore)}%`,
      icon: Activity,
    },
  ];

  const handleExport = async (questionnaireId, title) => {
    try {
      const blob = await trainerMonitoringApi.exportResults(questionnaireId);
      const filename = `${(title || 'questionnaire').replace(/[^a-z0-9]/gi, '-').toLowerCase()}-results.csv`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Export Ready', 'Questionnaire results downloaded as CSV.');
    } catch (err) {
      toast.error(
        'Export Failed',
        err.response?.data?.error?.message || 'Could not export CSV results. Please try again.'
      );
    }
  };

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading trainer dashboard">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <SkeletonCard key={i} className="h-24" />
          ))}
        </div>
        <SkeletonCard className="h-80" />
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <EmptyState
        title="Unable to load trainer dashboard"
        description="Something went wrong while fetching your training metrics."
        action={
          <Button onClick={() => summaryQuery.refetch()} className="min-h-[44px]">
            Try Again
          </Button>
        }
      />
    );
  }

  const columns = [
    {
      key: 'title',
      header: 'Questionnaire',
      render: q => <span className="font-medium text-ink">{q.title}</span>,
    },
    {
      key: 'courseTitle',
      header: 'Course',
      render: q => <span className="text-ink-muted">{q.courseTitle || '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: q => (
        <Badge
          variant={
            q.status === 'published' ? 'success' : q.status === 'closed' ? 'secondary' : 'outline'
          }
        >
          {q.status}
        </Badge>
      ),
    },
    {
      key: 'attemptCount',
      header: 'Attempts',
      align: 'right',
      render: q => q.attemptCount || 0,
    },
    {
      key: 'avgScore',
      header: 'Avg Score',
      align: 'right',
      render: q => `${formatNumber(q.avgScore)}%`,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: q => (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Export results for ${q.title}`}
            onClick={e => {
              e.stopPropagation();
              handleExport(q.id, q.title);
            }}
          >
            <Download className="w-4 h-4 mr-1" aria-hidden="true" />
            Export
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={`View analytics for ${q.title}`}
            onClick={e => {
              e.stopPropagation();
              setSelectedQuestionnaireId(q.id);
            }}
          >
            View Analytics
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Trainer Dashboard</h1>
          <p className="text-sm text-ink-muted">
            Monitor your courses, assessments, and trainee performance
          </p>
        </div>
        {selectedQuestionnaireId && (
          <Button
            variant="outline"
            onClick={() => setSelectedQuestionnaireId(null)}
            className="w-full sm:w-auto min-h-[44px]"
          >
            Back to Overview
          </Button>
        )}
      </div>

      {/* KPI Cards - stacked on mobile */}
      <section
        aria-label="Key training metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {kpiCards.map((card, idx) => (
          <Card key={idx} className="border border-surface-border">
            <CardContent className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-ink-muted truncate">{card.label}</p>
                  <p className="text-2xl font-bold text-ink mt-1 tabular-nums">{card.value}</p>
                  {card.sub && <p className="text-xs text-ink-muted mt-1">{card.sub}</p>}
                </div>
                <div className="p-2.5 bg-primary-50 rounded-control text-primary-700 shrink-0">
                  <card.icon className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* Questionnaires Overview */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Your Questionnaires</CardTitle>
            <CardDescription>
              Select a questionnaire to inspect participation and performance
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {questionnaires.length === 0 ? (
            <EmptyState
              icon={<Award className="w-8 h-8" aria-hidden="true" />}
              title="No questionnaires yet"
              description="Create your first assessment to start tracking trainee participation and scores."
              action={
                <Button
                  onClick={() => navigate('/trainer/questionnaires/create')}
                  className="min-h-[44px]"
                >
                  Create Questionnaire
                </Button>
              }
            />
          ) : (
            <Table
              columns={columns}
              data={questionnaires}
              keyField="id"
              stickyHeader
              ariaLabel="Trainer questionnaires overview"
              onRowClick={q => setSelectedQuestionnaireId(q.id)}
            />
          )}
        </CardContent>
      </Card>

      {/* Detail View - Participation & Performance */}
      {selectedQuestionnaireId && (
        <section aria-label="Questionnaire analytics">
          <ParticipationPage questionnaireId={selectedQuestionnaireId} />
          <PerformancePage questionnaireId={selectedQuestionnaireId} />
        </section>
      )}
    </div>
  );
}

export default TrainerDashboard;
