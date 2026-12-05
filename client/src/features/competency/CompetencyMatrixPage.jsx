import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Search, Sparkles } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonTable,
  useToast,
} from '../../components/index.js';
import { competencyApi } from './api.js';

export function CompetencyMatrixPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [trainerSearch, setTrainerSearch] = useState('');
  const [inspectCell, setInspectCell] = useState(null);
  const [verifyNotes, setVerifyNotes] = useState('');

  const {
    data: matrixRes,
    isLoading: matrixLoading,
    error: matrixError,
    refetch: refetchMatrix,
  } = useQuery({
    queryKey: ['competency', 'matrix'],
    queryFn: () => competencyApi.matrix(),
  });

  const matrix = matrixRes?.data;
  const subjects = useMemo(() => matrix?.subjects || [], [matrix]);
  const trainers = matrix?.trainers || [];
  const gaps = matrix?.gaps || [];

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [selectedSubjectId, subjects]);

  const {
    data: matchRes,
    isLoading: matchLoading,
    error: matchError,
  } = useQuery({
    queryKey: ['competency', 'match', selectedSubjectId],
    queryFn: () => competencyApi.match({ subject: selectedSubjectId, limit: 10 }),
    enabled: Boolean(selectedSubjectId),
  });

  const matchedTrainers = matchRes?.data || [];

  const verifyMutation = useMutation({
    mutationFn: ({ id, verified, notes }) => competencyApi.verify(id, { verified, notes }),
    onSuccess: (_res, vars) => {
      toast.success(vars.verified ? 'Competency verified' : 'Verification removed');
      setInspectCell(null);
      setVerifyNotes('');
      queryClient.invalidateQueries({ queryKey: ['competency'] });
    },
    onError: err => {
      toast.error('Verification failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const filteredTrainers = trainerSearch.trim()
    ? trainers.filter(t => {
        const q = trainerSearch.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          (t.organization || '').toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q)
        );
      })
    : trainers;

  const subjectOptions = subjects.map(s => ({
    value: s.id,
    label: `${s.name} (${s.code})`,
  }));

  const openInspectModal = (trainer, subject, cell) => {
    setInspectCell({ trainer, subject, cell });
    setVerifyNotes(cell.notes || '');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Competency Matrix</h1>
        <p className="text-sm text-ink-muted">
          Find ranked trainers for any subject, verify credentials, and spot subject coverage gaps.
        </p>
      </div>

      {/* Who can train X? Matcher */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary-700" aria-hidden="true" />
            <CardTitle>Who Can Train X?</CardTitle>
          </div>
          <div className="w-full sm:w-72">
            <Select
              aria-label="Subject for trainer match"
              placeholder="Select a subject"
              options={subjectOptions}
              value={selectedSubjectId}
              onChange={e => setSelectedSubjectId(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          {!selectedSubjectId ? (
            <p className="text-sm text-ink-muted">Select an active subject to rank trainers.</p>
          ) : matchLoading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="h-20 animate-pulse rounded-control bg-surface-muted" />
              <div className="h-20 animate-pulse rounded-control bg-surface-muted" />
            </div>
          ) : matchError ? (
            <p role="alert" className="text-sm text-danger-700">
              Unable to load matched trainers for this subject.
            </p>
          ) : matchedTrainers.length === 0 ? (
            <EmptyState
              title="No trainers matched yet"
              description="No approved trainers have declared competency for this subject."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {matchedTrainers.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-control border border-surface-border bg-surface px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold tabular-nums text-primary-800">
                        #{idx + 1}
                      </span>
                      <p className="truncate font-semibold text-ink">{item.trainer?.name}</p>
                      <Badge variant={item.verified ? 'success' : 'warning'} size="sm">
                        {item.verified ? 'Verified' : 'Unverified'}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-xs text-ink-muted">
                      Lv {item.proficiency}/5 · {item.yearsOfExperience} yrs exp ·{' '}
                      {item.ratingCount > 0 ? `${item.avgRating}/5 rating` : 'No ratings yet'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                      Score
                    </p>
                    <p className="text-lg font-bold tabular-nums text-primary-700">
                      {Number(item.score).toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Coverage Gaps */}
      {gaps.length > 0 && (
        <div
          role="region"
          aria-label="Subject coverage gaps"
          className="rounded-card border border-warning-100 bg-warning-50/70 p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-warning-600"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">
                Subject Coverage Gaps ({gaps.length})
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Subjects with zero approved trainers or only unverified trainer declarations.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {gaps.map(gap => (
                  <button
                    key={gap.subject.id}
                    type="button"
                    onClick={() => setSelectedSubjectId(gap.subject.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:border-primary-600"
                  >
                    <span className="font-mono text-ink-subtle">{gap.subject.code}</span>
                    <span>{gap.subject.name}</span>
                    <span
                      className={
                        gap.reason === 'no_trainers' ? 'text-danger-700' : 'text-warning-700'
                      }
                    >
                      · {gap.reason === 'no_trainers' ? 'No trainers' : 'Unverified only'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Trainers x Subjects Matrix */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Trainers × Subjects Matrix</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Click any declared cell to inspect evidence and verify or unverify credentials.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <Input
              aria-label="Filter trainers in matrix"
              placeholder="Search trainer..."
              leftAddon={<Search className="h-4 w-4" />}
              value={trainerSearch}
              onChange={e => setTrainerSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {matrixLoading ? (
            <div className="p-4">
              <SkeletonTable rows={4} />
            </div>
          ) : matrixError ? (
            <div role="alert" className="p-4 text-sm text-danger-700">
              Failed to load competency matrix.{' '}
              <button
                type="button"
                onClick={() => refetchMatrix()}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          ) : subjects.length === 0 || filteredTrainers.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No matrix data available"
                description="Ensure there are active subjects and approved trainers to populate the matrix."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-subtle text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                    <th className="sticky left-0 z-10 bg-surface-subtle px-4 py-3">Trainer</th>
                    {subjects.map(sub => (
                      <th key={sub.id} className="whitespace-nowrap px-4 py-3">
                        <div>{sub.name}</div>
                        <span className="font-mono text-[11px] font-normal text-ink-subtle">
                          {sub.code}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {filteredTrainers.map(trainer => (
                    <tr key={trainer.id} className="hover:bg-surface-subtle/50">
                      <td className="sticky left-0 z-10 bg-surface px-4 py-3">
                        <p className="font-medium text-ink">{trainer.name}</p>
                        <p className="text-xs text-ink-muted">
                          {trainer.organization || trainer.email}
                        </p>
                      </td>
                      {subjects.map(sub => {
                        const cell = trainer.competencies?.[sub.id];
                        if (!cell) {
                          return (
                            <td key={sub.id} className="px-4 py-3 text-center text-ink-subtle">
                              —
                            </td>
                          );
                        }
                        return (
                          <td key={sub.id} className="whitespace-nowrap px-4 py-3">
                            <button
                              type="button"
                              onClick={() => openInspectModal(trainer, sub, cell)}
                              className={`inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                                cell.verified
                                  ? 'border-success-100 bg-success-50 text-success-700 hover:bg-success-100/60'
                                  : 'border-warning-100 bg-warning-50 text-warning-700 hover:bg-warning-100/60'
                              }`}
                            >
                              {cell.verified && (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                Lv {cell.proficiency} · {cell.yearsOfExperience}y
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        isOpen={Boolean(inspectCell)}
        onClose={() => setInspectCell(null)}
        title="Competency verification"
        description={`${inspectCell?.trainer?.name || ''} — ${inspectCell?.subject?.name || ''}`}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setInspectCell(null)}>
              Close
            </Button>
            {inspectCell?.cell?.verified ? (
              <Button
                variant="outline"
                loading={verifyMutation.isPending}
                onClick={() =>
                  verifyMutation.mutate({
                    id: inspectCell.cell.id,
                    verified: false,
                    notes: verifyNotes,
                  })
                }
              >
                Unverify
              </Button>
            ) : (
              <Button
                loading={verifyMutation.isPending}
                onClick={() =>
                  verifyMutation.mutate({
                    id: inspectCell.cell.id,
                    verified: true,
                    notes: verifyNotes,
                  })
                }
              >
                Verify competency
              </Button>
            )}
          </div>
        }
      >
        {inspectCell && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-control border border-surface-border bg-surface-subtle p-3 tabular-nums">
              <div>
                <p className="text-xs text-ink-subtle">Proficiency</p>
                <p className="font-semibold text-ink">{inspectCell.cell.proficiency} / 5</p>
              </div>
              <div>
                <p className="text-xs text-ink-subtle">Experience</p>
                <p className="font-semibold text-ink">{inspectCell.cell.yearsOfExperience} years</p>
              </div>
            </div>

            {inspectCell.cell.certifications?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-ink-subtle">Certifications</p>
                <p className="mt-0.5 text-ink">{inspectCell.cell.certifications.join(', ')}</p>
              </div>
            )}

            {inspectCell.cell.evidenceUrls?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-ink-subtle">Evidence links</p>
                <ul className="mt-1 space-y-1">
                  {inspectCell.cell.evidenceUrls.map(url => (
                    <li key={url}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-xs font-medium text-primary-700 underline"
                      >
                        {url}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label htmlFor="verify-notes" className="mb-1 block text-xs font-medium text-ink">
                Verification notes (optional)
              </label>
              <textarea
                id="verify-notes"
                rows={2}
                value={verifyNotes}
                onChange={e => setVerifyNotes(e.target.value)}
                placeholder="Notes recorded in the audit log..."
                className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default CompetencyMatrixPage;
