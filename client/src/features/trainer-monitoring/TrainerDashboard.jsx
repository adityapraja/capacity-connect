import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Users, Award, Activity, Download } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SkeletonCard,
  Table,
  useToast,
} from '../../components/index.js';
import { trainerMonitoringApi } from './api.js';
import { ParticipationPage } from './ParticipationPage';
import { PerformancePage } from './PerformancePage';

function formatNumber(num) {
  if (num === null || num === undefined) return '—';
  return Number(num).toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

export function TrainerDashboard() {
  const toast = useToast();
  const [selectedQuestionnaireId, setSelectedQuestionnaireId] = useState(null);

  const summaryQuery = useQuery({
    queryKey: ['trainer-monitoring', 'summary'],
    queryFn: () => trainerMonitoringApi.getDashboardSummary(),
  });

  const summary = summaryQuery.data?.data || {};
  const questionnaires = summary.questionnaires || [];

  const kpiCards = [
    {
      label: 'Courses',
      value: summary.courses || 0,
      icon: BookOpen,
    },
    {
      label: 'Trainees',
      value: summary.trainees || 0,
      icon: Users,
    },
    {
      label: 'Published Questionnaires',
      value: summary.publishedQuestionnaires || 0,
      sub: `${summary.pendingQuestionnaires || 0} pending`,
      icon: Award,
    },
    {
      label: 'Avg Score',
      value: formatNumber(summary.avgScore) + '%',
      icon: Activity,
    },
  ];

  const handleExport = async (questionnaireId, title) => {
    try {
      const blob = await trainerMonitoringApi.exportResults(questionnaireId);
      const filename = `${title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-results.csv`;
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

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <SkeletonCard key={i} className="h-24" />
          ))}
        </div>
        <SkeletonCard className="h-96" />
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <div className="text-center py-12 text-muted">
        Failed to load dashboard. Please try again.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Trainer Dashboard</h1>
          <p className="text-muted">
            Monitor your courses, questionnaires, and trainee performance
          </p>
        </div>
        {selectedQuestionnaireId && (
          <Button variant="outline" onClick={() => setSelectedQuestionnaireId(null)}>
            Back to Dashboard
          </Button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card, idx) => (
          <Card key={idx} className="border border-primary-100">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted">{card.label}</p>
                  <p className="text-2xl font-bold mt-1">{card.value}</p>
                  {card.sub && <p className="text-xs text-muted mt-1">{card.sub}</p>}
                </div>
                <div className="p-2 bg-primary-50 rounded-lg text-primary-600">
                  <card.icon className="w-5 h-5" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Questionnaires Overview */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Your Questionnaires</CardTitle>
            <CardDescription>Select a questionnaire to view detailed analytics</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {questionnaires.length === 0 ? (
            <div className="text-center py-8 text-muted">
              <Award className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-lg">No questionnaires yet</p>
              <p>Create questionnaires in the Questionnaire Builder to see analytics here.</p>
            </div>
          ) : (
            <Table>
              <thead>
                <tr className="border-b border-muted">
                  <th className="text-left py-3 px-4">Questionnaire</th>
                  <th className="text-left py-3 px-4">Course</th>
                  <th className="text-left py-3 px-4">Status</th>
                  <th className="text-left py-3 px-4">Attempts</th>
                  <th className="text-left py-3 px-4">Avg Score</th>
                  <th className="text-right py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {questionnaires.map(q => (
                  <tr
                    key={q.id}
                    className="border-b border-muted/50 hover:bg-muted/30 cursor-pointer"
                    onClick={() => setSelectedQuestionnaireId(q.id)}
                  >
                    <td className="py-3 px-4 font-medium">{q.title}</td>
                    <td className="py-3 px-4 text-muted">{q.courseTitle || '—'}</td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          q.status === 'published'
                            ? 'success'
                            : q.status === 'closed'
                              ? 'secondary'
                              : 'outline'
                        }
                      >
                        {q.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">{q.attemptCount || 0}</td>
                    <td className="py-3 px-4">{formatNumber(q.avgScore)}%</td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={e => {
                            e.stopPropagation();
                            handleExport(q.id, q.title);
                          }}
                        >
                          <Download className="w-4 h-4 mr-1" /> Export
                        </Button>
                        <span className="text-muted text-sm">View →</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Detail View - Participation or Performance */}
      {selectedQuestionnaireId && (
        <>
          <ParticipationPage questionnaireId={selectedQuestionnaireId} />
          <PerformancePage questionnaireId={selectedQuestionnaireId} />
        </>
      )}
    </div>
  );
}

export default TrainerDashboard;
