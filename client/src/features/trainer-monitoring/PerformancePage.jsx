'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BarChart2 } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  SkeletonCard,
  Table,
} from '@/components';
import { ChartCard, DistributionBarChart } from '@/components/charts';
import { trainerMonitoringApi } from './api';

function formatNumber(num) {
  if (num === null || num === undefined) return '—';
  return Number(num).toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

function PerformanceStats({ data }) {
  if (!data) return null;

  const stats = [
    { label: 'Attempts', value: data.attempts || 0, color: 'text-primary-700' },
    { label: 'Avg Score', value: `${formatNumber(data.avgScore)}%`, color: 'text-primary-700' },
    { label: 'Median Score', value: `${formatNumber(data.medianScore)}%`, color: 'text-ink' },
    { label: 'Pass Rate', value: `${formatNumber(data.passRate)}%`, color: 'text-success-700' },
    { label: 'Passed', value: data.passCount || 0, color: 'text-success-700' },
    { label: 'Failed', value: data.failCount || 0, color: 'text-danger-700' },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
      {stats.map((stat, idx) => (
        <Card key={idx} className="border-surface-border">
          <CardContent className="p-4">
            <p className="text-sm text-ink-muted">{stat.label}</p>
            <p className={`text-2xl font-bold mt-1 tabular-nums ${stat.color}`}>{stat.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function PerformancePage({ questionnaireId }) {
  const params = useParams();
  const effectiveId = questionnaireId || params?.id;

  const query = useQuery({
    queryKey: ['trainer-monitoring', 'performance', effectiveId],
    queryFn: () => trainerMonitoringApi.getPerformance(effectiveId),
    enabled: !!effectiveId,
  });

  if (query.isLoading) {
    return (
      <Card className="mt-6" role="status" aria-label="Loading performance analytics">
        <CardContent className="pt-6">
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <Card className="mt-6 border-danger-200">
        <CardContent className="py-8 text-center text-danger-700" role="alert">
          Failed to load performance analytics. Please try refreshing the page.
        </CardContent>
      </Card>
    );
  }

  const data = query.data?.data;

  if (!data || data.attempts === 0) {
    return (
      <div className="mt-6">
        <EmptyState
          icon={<BarChart2 className="w-8 h-8" aria-hidden="true" />}
          title="No performance data yet"
          description="Score distributions and question difficulty metrics will appear once trainees submit attempts."
        />
      </div>
    );
  }

  const distributionData =
    data.scoreDistribution?.map(d => ({
      label: d.range,
      count: d.count,
    })) || [];

  const difficultyData =
    data.questionDifficulty?.map((q, idx) => ({
      id: q.questionId || `q-${idx}`,
      question: `Q${idx + 1}`,
      correctPercentage: q.correctPercentage,
      attempts: q.attempts,
      text: q.questionText,
    })) || [];

  const difficultyColumns = [
    {
      key: 'question',
      header: 'Question',
      render: q => (
        <div className="max-w-xs">
          <p className="font-medium text-ink">{q.question}</p>
          <p className="text-xs text-ink-muted truncate">{q.text}</p>
        </div>
      ),
    },
    {
      key: 'correctPercentage',
      header: 'Correct %',
      align: 'right',
      render: q => (
        <span className="font-medium tabular-nums">{q.correctPercentage.toFixed(1)}%</span>
      ),
    },
    {
      key: 'attempts',
      header: 'Attempts',
      align: 'right',
      render: q => <span className="text-ink-muted tabular-nums">{q.attempts}</span>,
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      render: q => {
        let label = 'Easy';
        let color = 'text-success-700';
        if (q.correctPercentage < 40) {
          label = 'Hard';
          color = 'text-danger-700';
        } else if (q.correctPercentage < 70) {
          label = 'Medium';
          color = 'text-warning-700';
        }
        return <span className={`font-medium ${color}`}>{label}</span>;
      },
    },
  ];

  return (
    <div className="space-y-6 mt-6">
      <Card>
        <CardHeader>
          <CardTitle>Performance Analytics</CardTitle>
          <CardDescription>Score distribution and question difficulty analysis</CardDescription>
        </CardHeader>
        <CardContent>
          <PerformanceStats data={data} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <ChartCard
            title="Score Distribution"
            description="Number of trainees in each score range"
            isEmpty={distributionData.length === 0}
            emptyTitle="No score data"
          >
            <DistributionBarChart
              data={distributionData}
              xKey="label"
              series={[{ key: 'count', name: 'Trainees', color: '#2e3a2f' }]}
              height={280}
            />
          </ChartCard>
        </div>

        <div className="min-w-0">
          <ChartCard
            title="Question Difficulty"
            description="Percentage of correct answers per question (lower = harder)"
            isEmpty={difficultyData.length === 0}
            emptyTitle="No question data"
          >
            <DistributionBarChart
              data={difficultyData}
              xKey="question"
              series={[{ key: 'correctPercentage', name: '% Correct', color: '#5c3822' }]}
              height={280}
            />
          </ChartCard>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Question Difficulty Details</CardTitle>
          <CardDescription>Per-question correct percentage and attempt counts</CardDescription>
        </CardHeader>
        <CardContent>
          <Table
            columns={difficultyColumns}
            data={difficultyData}
            keyField="id"
            stickyHeader
            ariaLabel="Question difficulty breakdown"
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default PerformancePage;
