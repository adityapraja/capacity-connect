'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState } from '@/components';
import { selectAuth } from '@/store/authSlice';

const ROLE_GUIDES = {
  trainee: {
    id: 'trainee',
    label: 'Trainee Guide',
    summary:
      'Enroll in courses, complete timed assessments, track competency, and earn verified certificates.',
    icon: BookOpen,
    steps: [
      {
        title: '1. Discover & Enroll in Courses',
        description:
          'Browse published courses by subject or level in the Course Catalog, review the syllabus, and enroll to add them to My Learning.',
        href: '/courses',
        cta: 'Browse Catalog',
      },
      {
        title: '2. Complete Lessons & Assessments',
        description:
          'Track lesson completion in My Learning. When starting an assessment, your draft answers autosave locally and on the server until you submit or the timer expires.',
        href: '/trainee/learning',
        cta: 'Open My Learning',
      },
      {
        title: '3. Review Results & Competency Progress',
        description:
          'Inspect score breakdowns, question feedback, and topic competency growth after every graded attempt.',
        href: '/trainee/results',
        cta: 'View Results',
      },
      {
        title: '4. Download & Verify Certificates',
        description:
          'Once you pass required assessments, download your PDF certificate and share its verification code with employers or institutions.',
        href: '/trainee/certificates',
        cta: 'My Certificates',
      },
    ],
  },
  trainer: {
    id: 'trainer',
    label: 'Trainer Guide',
    summary:
      'Author courses and question banks, monitor cohort participation, and review trainee competency.',
    icon: ClipboardCheck,
    steps: [
      {
        title: '1. Curate Trainer Library & Materials',
        description:
          'Upload structured reading packets, slides, and reference guides in the Trainer Library and attach them to assessments.',
        href: '/trainer/library',
        cta: 'Open Trainer Library',
      },
      {
        title: '2. Build Assessments & Question Banks',
        description:
          'Create timed MCQ/short-answer questionnaires, configure pass percentages and attempt limits, and link them to your courses.',
        href: '/trainer/questionnaires',
        cta: 'Open Questionnaires',
      },
      {
        title: '3. Monitor Cohort Participation & Scores',
        description:
          'Use the Trainer Dashboard, Participation, and Performance analytics to identify at-risk trainees and score distributions.',
        href: '/trainer/dashboard',
        cta: 'Trainer Dashboard',
      },
      {
        title: '4. Track Competency & Course Feedback',
        description:
          'Review domain-level competency heatmaps and address validated trainee feedback to keep materials accurate.',
        href: '/trainer/competency',
        cta: 'Competency View',
      },
    ],
  },
  admin: {
    id: 'admin',
    label: 'Admin Guide',
    summary:
      'Govern user approvals, taxonomy subjects, counter integrity, platform analytics, and audit compliance.',
    icon: ShieldCheck,
    steps: [
      {
        title: '1. Review Approvals & User Access',
        description:
          'Approve or reject pending trainer registrations and manage account statuses across the directory.',
        href: '/admin/users/pending',
        cta: 'Pending Approvals',
      },
      {
        title: '2. Curate Subjects & Competency Matrix',
        description:
          'Maintain canonical subject categories and configure organization-wide competency thresholds and benchmarks.',
        href: '/admin/subjects',
        cta: 'Manage Subjects',
      },
      {
        title: '3. Monitor Platform Analytics & Reports',
        description:
          'Inspect enrollment trends, pass rates, export CSV analytics reports, and trigger counter reconciliation if needed.',
        href: '/admin/dashboard',
        cta: 'Admin Dashboard',
      },
      {
        title: '4. Audit Logs, Announcements & Moderation',
        description:
          'Review immutable audit trails, publish platform-wide announcements, and moderate flagged course feedback.',
        href: '/admin/audit-logs',
        cta: 'View Audit Logs',
      },
    ],
  },
};

const FAQ_ITEMS = [
  {
    id: 'autosave',
    roles: ['trainee'],
    question: 'What happens if my browser closes during an assessment?',
    answer:
      'Your selected answers autosave periodically during active attempts. Re-open the assessment before the timer expires to resume where you left off.',
  },
  {
    id: 'certificate-verify',
    roles: ['trainee', 'trainer', 'admin'],
    question: 'How does public certificate verification work?',
    answer:
      'Every issued certificate carries a unique 12-character verification code (for example, A1B2C3D4E5F6). Anyone can verify its authenticity at /certificates/verify without signing in.',
  },
  {
    id: 'trainer-approval',
    roles: ['trainer', 'admin'],
    question: 'Why does a newly registered trainer see Pending Approval?',
    answer:
      'Trainer accounts require administrator review before gaining course authoring and cohort analytics permissions. Admins can approve pending accounts from /admin/users/pending.',
  },
  {
    id: 'counter-sync',
    roles: ['admin'],
    question: 'How are enrollment counts and average ratings kept accurate?',
    answer:
      'Nightly reconciliation jobs recalculate denormalized course and questionnaire counters from source records. Admins can also trigger reconciliation on demand from the Admin Dashboard.',
  },
  {
    id: 'accessibility',
    roles: ['trainee', 'trainer', 'admin'],
    question: 'Does Capacity Connect support keyboard navigation and screen readers?',
    answer:
      'Yes. Navigation menus, modals, forms, assessments, and result charts include keyboard focus management, ARIA landmarks, and high-contrast status indicators.',
  },
];

export function HelpGuideView() {
  const { user, isAuthenticated } = useSelector(selectAuth);
  const detectedRole = user?.role && ROLE_GUIDES[user.role] ? user.role : 'trainee';

  const [selectedRole, setSelectedRole] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const activeRole = selectedRole || detectedRole;
  const currentGuide = ROLE_GUIDES[activeRole] || ROLE_GUIDES.trainee;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSteps = useMemo(() => {
    if (!normalizedQuery) return currentGuide.steps;
    return currentGuide.steps.filter(
      step =>
        step.title.toLowerCase().includes(normalizedQuery) ||
        step.description.toLowerCase().includes(normalizedQuery)
    );
  }, [currentGuide, normalizedQuery]);

  const filteredFaqs = useMemo(() => {
    return FAQ_ITEMS.filter(item => {
      const roleMatch = !normalizedQuery ? item.roles.includes(activeRole) : true;
      if (!roleMatch) return false;
      if (!normalizedQuery) return true;
      return (
        item.question.toLowerCase().includes(normalizedQuery) ||
        item.answer.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeRole, normalizedQuery]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>User Guide &amp; Documentation</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Capacity Connect Help Center
          </h1>
          <p className="max-w-2xl text-sm text-ink-muted">
            Step-by-step workflows and answers tailored to your role
            {isAuthenticated && user?.role ? ` (signed in as ${user.role})` : ''}.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="help-search" className="sr-only">
            Search guides and FAQs
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="help-search"
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search workflows or FAQs..."
              className="w-full rounded-lg border border-surface-border bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
          </div>
        </div>
      </header>

      <section aria-label="Role guide selector">
        <div
          role="tablist"
          aria-label="Select user role guide"
          className="inline-flex flex-wrap gap-2 rounded-xl border border-surface-border bg-surface-subtle p-1.5"
        >
          {Object.values(ROLE_GUIDES).map(guide => {
            const Icon = guide.icon;
            const isSelected = activeRole === guide.id;
            return (
              <button
                key={guide.id}
                type="button"
                role="tab"
                id={`tab-${guide.id}`}
                aria-selected={isSelected}
                aria-controls={`panel-${guide.id}`}
                onClick={() => setSelectedRole(guide.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                  isSelected
                    ? 'bg-surface text-primary-700 shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{guide.label}</span>
                {detectedRole === guide.id && isAuthenticated && (
                  <Badge variant="primary" size="sm">
                    Your Role
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section
        role="tabpanel"
        id={`panel-${currentGuide.id}`}
        aria-labelledby={`tab-${currentGuide.id}`}
        className="space-y-4"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-ink">{currentGuide.label}</h2>
          <p className="text-sm text-ink-muted">{currentGuide.summary}</p>
        </div>

        {filteredSteps.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" aria-hidden="true" />}
            title="No matching guide steps"
            description="Try a different keyword or clear your search filter to view all role steps."
            action={
              <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                Clear search
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredSteps.map(step => (
              <Card key={step.title} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-start gap-2 text-base">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary-600"
                      aria-hidden="true"
                    />
                    <span>{step.title}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  <p className="text-sm text-ink-muted">{step.description}</p>
                  {isAuthenticated || step.href.startsWith('/courses') ? (
                    <div>
                      <Link
                        href={step.href}
                        className="inline-flex items-center text-sm font-medium text-primary-600 hover:text-primary-700 hover:underline"
                      >
                        {step.cta} →
                      </Link>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="faq-heading" className="space-y-4">
        <h2 id="faq-heading" className="text-lg font-semibold text-ink">
          Frequently Asked Questions
        </h2>
        {filteredFaqs.length === 0 ? (
          <p className="text-sm text-ink-muted">No FAQs matched &ldquo;{searchQuery}&rdquo;.</p>
        ) : (
          <div className="divide-y divide-surface-border rounded-xl border border-surface-border bg-surface">
            {filteredFaqs.map(faq => (
              <details key={faq.id} className="group p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
                  <span>{faq.question}</span>
                  <span
                    aria-hidden="true"
                    className="text-ink-muted transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{faq.answer}</p>
              </details>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="quick-links-heading">
        <Card>
          <CardHeader>
            <CardTitle id="quick-links-heading" className="text-base">
              Quick Utilities &amp; Verification
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link
              href="/certificates/verify"
              className="inline-flex items-center gap-2 rounded-lg border border-surface-border px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              <Award className="h-4 w-4 text-primary-600" aria-hidden="true" />
              <span>Verify a Certificate</span>
            </Link>
            <Link
              href="/courses"
              className="inline-flex items-center gap-2 rounded-lg border border-surface-border px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              <BookOpen className="h-4 w-4 text-primary-600" aria-hidden="true" />
              <span>Browse Course Catalog</span>
            </Link>
            {isAuthenticated ? (
              <Link
                href="/settings"
                className="inline-flex items-center gap-2 rounded-lg border border-surface-border px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
              >
                <Users className="h-4 w-4 text-primary-600" aria-hidden="true" />
                <span>Account Settings</span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-surface-border px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
              >
                <Users className="h-4 w-4 text-primary-600" aria-hidden="true" />
                <span>Sign In to Your Account</span>
              </Link>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default HelpGuideView;
