import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  GraduationCap,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SkeletonCard,
  Table,
  useToast,
} from '../../components/index.js';
import { ChartCard, DistributionBarChart, TrendLineChart } from '../../components/charts/index.js';
import { analyticsApi } from './api.js';

const GROUP_OPTIONS = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
];

const REPORT_TYPE_OPTIONS = [
  { value: 'enrollments', label: 'Enrollments report' },
  { value: 'assessments', label: 'Assessments report' },
  { value: 'certifications', label: 'Certifications report' },
  { value: 'users', label: 'Users report' },
];

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function AdminDashboardPage() {
  const toast = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [groupBy, setGroupBy] = useState('week');
  const [reportType, setReportType] = useState('enrollments');
  const [exportingFormat, setExportingFormat] = useState(null);

  const rangeParams = {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
  const seriesParams = { ...rangeParams, groupBy };

  const overviewQuery = useQuery({
    queryKey: ['admin-analytics', 'overview'],
    queryFn: () => analyticsApi.getOverview(),
  });
  const enrollmentsQuery = useQuery({
    queryKey: ['admin-analytics', 'enrollments', seriesParams],
    queryFn: () => analyticsApi.getEnrollments(seriesParams),
  });
  const assessmentsQuery = useQuery({
    queryKey: ['admin-analytics', 'assessments', rangeParams],
    queryFn: () => analyticsApi.getAssessments(rangeParams),
  });
  const participationQuery = useQuery({
    queryKey: ['admin-analytics', 'participation', rangeParams],
    queryFn: () => analyticsApi.getParticipation(rangeParams),
  });
  const feedbackQuery = useQuery({
    queryKey: ['admin-analytics', 'feedback', rangeParams],
    queryFn: () => analyticsApi.getFeedback(rangeParams),
  });
  const certificationsQuery = useQuery({
    queryKey: ['admin-analytics', 'certifications', seriesParams],
    queryFn: () => analyticsApi.getCertifications(seriesParams),
  });

  const handleExport = async format => {
    setExportingFormat(format);
    try {
      const blob = await analyticsApi.exportReport(reportType, {
        ...rangeParams,
        format,
      });
      const filename = `${reportType}-report.${format}`;
      downloadBlob(blob, filename);
      toast.success(`Exported ${reportType} as ${format.toUpperCase()}`);
    } catch (err) {
      toast.error(
        err?.response?.data?.error?.message || `Failed to export ${format.toUpperCase()}`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const overview = overviewQuery.data?.data || {};
  const users = overview.users || {};
  const courses = overview.courses || {};
  const assessments = overview.assessments || {};
  const totalUsers = (users.trainee || 0) + (users.trainer || 0) + (users.admin || 0);

  const enrollmentSeries = enrollmentsQuery.data?.data || [];
  const assessmentStats = assessmentsQuery.data?.data || [];
  const participationStats = participationQuery.data?.data || [];
  const feedbackStats = feedbackQuery.data?.data || [];
  const certificationSeries = certificationsQuery.data?.data || [];

  const kpiCards = [
    {
      label: 'Active Users',
      value: totalUsers,
      sub: `${users.pending || 0} pending approvals`,
      icon: Users,
    },
    {
      label: 'Published Courses',
      value: courses.published || 0,
      sub: `${courses.draft || 0} drafts`,
      icon: BookOpen,
    },
    {
      label: 'Total Enrollments',
      value: overview.enrollments || 0,
      sub: `${Math.round((overview.participationRate || 0) * 100)}% participation`,
      icon: GraduationCap,
    },
    {
      label: 'Assessments Conducted',
      value: assessments.conducted || 0,
      sub: `Avg ${assessments.avgScore || 0}% · Pass ${Math.round((assessments.passRate || 0) * 100)}%`,
      icon: CheckCircle2,
    },
    {
      label: 'Certificates Issued',
      value: overview.certificates || 0,
      sub: 'Verified credentials',
      icon: Award,
    },
    {
      label: 'Participation Rate',
      value: `${Math.round((overview.participationRate || 0) * 100)}%`,
      sub: 'Active vs enrolled learners',
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Admin analytics dashboard</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Monitor platform growth, course participation, assessment outcomes, and export reports.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-48">
            <Select
              label="Report type"
              options={REPORT_TYPE_OPTIONS}
              placeholder=""
              value={reportType}
              onChange={e => setReportType(e.target.value)}
            />
          </div>
          <Button
            variant="outline"
            size="md"
            leftIcon={<Download className="h-4 w-4" />}
            loading={exportingFormat === 'csv'}
            disabled={Boolean(exportingFormat)}
            onClick={() => handleExport('csv')}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Download className="h-4 w-4" />}
            loading={exportingFormat === 'pdf'}
            disabled={Boolean(exportingFormat)}
            onClick={() => handleExport('pdf')}
          >
            Export PDF
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-4 sm:items-end">
          <Input
            label="From date"
            type="date"
            value={from}
            onChange={e => setFrom(e.target.value)}
          />
          <Input label="To date" type="date" value={to} onChange={e => setTo(e.target.value)} />
          <Select
            label="Group by"
            options={GROUP_OPTIONS}
            placeholder=""
            value={groupBy}
            onChange={e => setGroupBy(e.target.value)}
          />
          <Button
            variant="ghost"
            onClick={() => {
              setFrom('');
              setTo('');
              setGroupBy('week');
            }}
          >
            Reset filters
          </Button>
        </CardContent>
      </Card>

      {overviewQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : overviewQuery.isError ? (
        <Card role="alert">
          <CardContent className="flex items-center justify-between p-4 text-sm text-danger-700">
            <span>Failed to load analytics overview.</span>
            <Button size="sm" variant="outline" onClick={() => overviewQuery.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kpiCards.map(kpi => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="flex items-start justify-between gap-3 p-5">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                      {kpi.label}
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{kpi.value}</p>
                    <p className="mt-1 text-xs text-ink-muted">{kpi.sub}</p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Enrollment & completion trends"
          description="Learner enrollments and course completions over time."
          loading={enrollmentsQuery.isLoading}
          error={enrollmentsQuery.error}
          isEmpty={enrollmentSeries.length === 0}
        >
          <TrendLineChart
            data={enrollmentSeries}
            xKey="label"
            series={[
              { key: 'enrollments', name: 'Enrollments' },
              { key: 'completions', name: 'Completions' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Certifications issued"
          description="Credentials granted during the selected period."
          loading={certificationsQuery.isLoading}
          error={certificationsQuery.error}
          isEmpty={certificationSeries.length === 0}
        >
          <TrendLineChart
            data={certificationSeries}
            xKey="label"
            series={[{ key: 'issued', name: 'Issued certificates' }]}
          />
        </ChartCard>

        <ChartCard
          title="Assessment performance by subject"
          description="Average percentage scores and pass counts."
          loading={assessmentsQuery.isLoading}
          error={assessmentsQuery.error}
          isEmpty={assessmentStats.length === 0}
        >
          <DistributionBarChart
            data={assessmentStats}
            xKey="subject"
            series={[
              { key: 'attempts', name: 'Attempts' },
              { key: 'avgScore', name: 'Avg Score %' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Course participation"
          description="Enrolled vs active learners per course."
          loading={participationQuery.isLoading}
          error={participationQuery.error}
          isEmpty={participationStats.length === 0}
        >
          <DistributionBarChart
            data={participationStats}
            xKey="course"
            series={[
              { key: 'enrolled', name: 'Enrolled' },
              { key: 'active', name: 'Active' },
            ]}
          />
        </ChartCard>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Course feedback summary</CardTitle>
        </CardHeader>
        <CardContent>
          <Table
            columns={[
              { key: 'course', header: 'Course' },
              {
                key: 'avgRating',
                header: 'Average rating',
                render: row => <Badge variant="primary">{row.avgRating} / 5</Badge>,
              },
              { key: 'count', header: 'Responses' },
            ]}
            data={feedbackStats}
            loading={feedbackQuery.isLoading}
            emptyMessage="No course feedback recorded yet."
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default AdminDashboardPage;
