import { useState } from 'react';
import { FileText } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Pagination,
  Table,
} from '../../components/index.js';
import { useMyAttempts } from '../attempts/index.js';

export function MyResultsPage() {
  const [page, setPage] = useState(1);
  const [limit] = useState(10);

  const query = useMyAttempts({ page, limit, sort: '-submittedAt' });

  const data = query.data?.data?.items || [];
  const meta = query.data?.data?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 };

  if (query.isLoading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted">Loading your results...</CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">My Results</h1>
        <p className="text-muted">View your assessment attempt history and scores</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Attempt History</CardTitle>
          <CardDescription>All your assessment attempts across courses</CardDescription>
        </CardHeader>
        <CardContent>
          {data.length === 0 ? (
            <div className="text-center py-12 text-muted">
              <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-lg">No attempts yet</p>
              <p>Start an assessment from the Assessments page to see your results here.</p>
            </div>
          ) : (
            <>
              <Table>
                <thead>
                  <tr className="border-b border-muted">
                    <th className="text-left py-3 px-4">Assessment</th>
                    <th className="text-left py-3 px-4">Course</th>
                    <th className="text-left py-3 px-4">Attempt</th>
                    <th className="text-left py-3 px-4">Status</th>
                    <th className="text-left py-3 px-4">Score</th>
                    <th className="text-left py-3 px-4">Result</th>
                    <th className="text-left py-3 px-4">Submitted</th>
                    <th className="text-right py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map(attempt => (
                    <tr key={attempt.id} className="border-b border-muted/50 hover:bg-muted/30">
                      <td className="py-3 px-4">
                        <p className="font-medium">
                          {attempt.questionnaire?.title || 'Unknown Assessment'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-muted">
                        {attempt.questionnaire?.course?.title || '—'}
                      </td>
                      <td className="py-3 px-4 text-muted">#{attempt.attemptNo || 1}</td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            attempt.status === 'submitted'
                              ? 'success'
                              : attempt.status === 'auto_submitted'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {attempt.status?.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-medium">
                        {attempt.percentage !== null && attempt.percentage !== undefined
                          ? `${attempt.percentage.toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={attempt.passed ? 'success' : 'danger'}>
                          {attempt.passed ? 'Pass' : 'Fail'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-muted">
                        {attempt.submittedAt
                          ? new Date(attempt.submittedAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <a
                          href={`/trainee/results/${attempt.id}`}
                          className="text-primary hover:underline text-sm"
                        >
                          View Details
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>

              <Pagination
                currentPage={meta.page}
                totalPages={meta.totalPages}
                onPageChange={setPage}
                showPageSize={false}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default MyResultsPage;
