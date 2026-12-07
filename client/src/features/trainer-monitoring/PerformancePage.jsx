import { useQuery } from '@tanstack/react-query';
import { BarChart2 } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SkeletonCard,
  Table,
} from '../../components/index.js';
import { ChartCard, DistributionBarChart } from '../../components/charts/index.js';
import { trainerMonitoringApi } from './api.js';

function formatNumber(num) {
  if (num === null || num === undefined) return '—';
  return Number(num).toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

function PerformanceStats({ data }) {
  if (!data) return null;

  const stats = [
    { label: 'Attempts', value: data.attempts || 0, icon: '📝', color: 'text-primary' },
    {
      label: 'Avg Score',
      value: `${formatNumber(data.avgScore)}%`,
      icon: '📊',
      color: 'text-primary',
    },
    {
      label: 'Median Score',
      value: `${formatNumber(data.medianScore)}%`,
      icon: '📈',
      color: 'text-secondary',
    },
    {
      label: 'Pass Rate',
      value: `${formatNumber(data.passRate)}%`,
      icon: '✅',
      color: 'text-success',
    },
    { label: 'Passed', value: data.passCount || 0, icon: '✓', color: 'text-success' },
    { label: 'Failed', value: data.failCount || 0, icon: '✗', color: 'text-danger' },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
      {stats.map((stat, idx) => (
        <Card key={idx} className="border-primary-100">
          <CardContent className="p-4">
            <p className="text-sm text-muted">{stat.label}</p>
            <p className="text-2xl font-bold mt-1 {stat.color}">{stat.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function PerformancePage({ questionnaireId }) {
  const query = useQuery({
    queryKey: ['trainer-monitoring', 'performance', questionnaireId],
    queryFn: () => trainerMonitoringApi.getPerformance(questionnaireId),
    enabled: !!questionnaireId,
  });

  if (query.isLoading) {
    return (
      <Card className="mt-6">
        <CardContent>
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <Card className="mt-6 border-danger-200">
        <CardContent className="py-8 text-center text-danger">
          Failed to load performance data.
        </CardContent>
      </Card>
    );
  }

  const data = query.data?.data;

  if (!data || data.attempts === 0) {
    return (
      <Card className="mt-6">
        <CardContent className="py-12 text-center text-muted">
          <BarChart2 className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p className="text-lg">No performance data available</p>
          <p>Trainees need to complete attempts to generate analytics.</p>
        </CardContent>
      </Card>
    );
  }

  const distributionData =
    data.scoreDistribution?.map(d => ({
      label: d.range,
      count: d.count,
    })) || [];

  const difficultyData =
    data.questionDifficulty?.map((q, idx) => ({
      question: `Q${idx + 1}`,
      correctPercentage: q.correctPercentage,
      attempts: q.attempts,
      text: q.questionText,
    })) || [];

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

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Score Distribution"
          description="Number of trainees in each score range"
          isEmpty={distributionData.length === 0}
          emptyTitle="No score data"
        >
          <DistributionBarChart
            data={distributionData}
            xKey="label"
            series={[{ key: 'count', name: 'Trainees', color: '#2563eb' }]}
            height={300}
          />
        </ChartCard>

        <ChartCard
          title="Question Difficulty"
          description="Percentage of correct answers per question (lower = harder)"
          isEmpty={difficultyData.length === 0}
          emptyTitle="No question data"
        >
          <DistributionBarChart
            data={difficultyData}
            xKey="question"
            series={[{ key: 'correctPercentage', name: '% Correct', color: '#059669' }]}
            height={300}
          />
        </ChartCard>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Question Difficulty Details</CardTitle>
          <CardDescription>Per-question correct percentage and attempt counts</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <thead>
              <tr className="border-b border-muted">
                <th className="text-left py-3 px-4">Question</th>
                <th className="text-left py-3 px-4">Correct %</th>
                <th className="text-left py-3 px-4">Attempts</th>
                <th className="text-left py-3 px-4">Difficulty</th>
              </tr>
            </thead>
            <tbody>
              {difficultyData.map((q, idx) => {
                let difficultyLabel = 'Easy';
                let difficultyColor = 'text-success';
                if (q.correctPercentage < 40) {
                  difficultyLabel = 'Hard';
                  difficultyColor = 'text-danger';
                } else if (q.correctPercentage < 70) {
                  difficultyLabel = 'Medium';
                  difficultyColor = 'text-warning';
                }
                return (
                  <tr key={idx} className="border-b border-muted/50">
                    <td className="py-3 px-4">
                      <p className="font-medium">Q{idx + 1}</p>
                      <p className="text-sm text-muted truncate max-w-xs">{q.text}</p>
                    </td>
                    <td className="py-3 px-4 font-medium">{q.correctPercentage.toFixed(1)}%</td>
                    <td className="py-3 px-4 text-muted">{q.attempts}</td>
                    <td className="py-3 px-4">
                      <span className={`font-medium ${difficultyColor}`}>{difficultyLabel}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export default PerformancePage;
