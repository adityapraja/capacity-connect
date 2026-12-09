import { useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Plus, Search } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  FileUpload,
  Input,
  Modal,
  Pagination,
  Select,
  SkeletonCard,
  Table,
  useToast,
} from '../components/index.js';

const DEMO_COURSES = [
  {
    id: '1',
    title: 'Data Analytics 101',
    subject: 'Data Analytics',
    level: 'beginner',
    status: 'published',
    enrolled: 42,
  },
  {
    id: '2',
    title: 'Strategic Leadership',
    subject: 'Leadership & Management',
    level: 'intermediate',
    status: 'published',
    enrolled: 28,
  },
  {
    id: '3',
    title: 'Cyber Hygiene Essentials',
    subject: 'Cyber Security',
    level: 'beginner',
    status: 'draft',
    enrolled: 0,
  },
  {
    id: '4',
    title: 'Agile Project Delivery',
    subject: 'Project Management',
    level: 'advanced',
    status: 'archived',
    enrolled: 64,
  },
];

const STATUS_VARIANT = {
  published: 'success',
  draft: 'warning',
  archived: 'neutral',
};

const SUBJECT_OPTIONS = [
  { value: 'DATA101', label: 'Data Analytics (DATA101)' },
  { value: 'LEAD101', label: 'Leadership & Management (LEAD101)' },
  { value: 'CYB101', label: 'Cyber Security (CYB101)' },
  { value: 'PROJ101', label: 'Project Management (PROJ101)' },
];

export function ComponentDemoPage() {
  const toast = useToast();

  // Catalog table state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tableLoading, setTableLoading] = useState(false);
  const [sortBy, setSortBy] = useState('title');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);

  // Course form + validation recovery state
  const [courseTitle, setCourseTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [formErrors, setFormErrors] = useState({});

  // Modal & upload state
  const [modalOpen, setModalOpen] = useState(false);
  const [files, setFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);

  const visibleCourses = useMemo(() => {
    const query = search.trim().toLowerCase();
    return DEMO_COURSES.filter(course => {
      const matchesQuery =
        !query ||
        course.title.toLowerCase().includes(query) ||
        course.subject.toLowerCase().includes(query);
      const matchesStatus = !statusFilter || course.status === statusFilter;
      return matchesQuery && matchesStatus;
    }).sort((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [search, statusFilter, sortBy, sortOrder]);

  const columns = [
    { key: 'title', header: 'Course', sortable: true },
    { key: 'subject', header: 'Subject', sortable: true },
    {
      key: 'level',
      header: 'Level',
      render: row => <Badge variant="primary">{row.level}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: row => (
        <Badge variant={STATUS_VARIANT[row.status] || 'neutral'} dot>
          {row.status}
        </Badge>
      ),
    },
    { key: 'enrolled', header: 'Enrolled', align: 'right', sortable: true },
  ];

  const handleTitleChange = value => {
    setCourseTitle(value);
    if (formErrors.title && value.trim().length >= 3) {
      setFormErrors(prev => ({ ...prev, title: undefined }));
    }
  };

  const handleSubjectChange = value => {
    setSubject(value);
    if (formErrors.subject && value) {
      setFormErrors(prev => ({ ...prev, subject: undefined }));
    }
  };

  const handleFormSubmit = event => {
    event.preventDefault();
    const nextErrors = {};
    if (courseTitle.trim().length < 3) {
      nextErrors.title = 'Course title must be at least 3 characters.';
    }
    if (!subject) {
      nextErrors.subject = 'Select a subject from the taxonomy.';
    }

    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Validation failed', 'Fix the highlighted fields to continue.');
      return;
    }

    toast.success('Draft saved', `"${courseTitle.trim()}" is ready for review.`);
  };

  const handleFilesSelected = selected => {
    setFiles(prev => [...prev, ...selected]);
    setUploadProgress(65);
    toast.info('Files queued', `${selected.length} file(s) ready for presigned upload.`);
  };

  return (
    <div className="min-h-screen bg-surface-subtle text-ink">
      <header className="border-b border-surface-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-700 text-white">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                  Capacity Connect — UI Component Library
                </h1>
                <Badge variant="primary" dot>
                  Phase 0
                </Badge>
              </div>
              <p className="mt-1 max-w-[65ch] text-sm text-ink-muted">
                Core accessible components and design tokens for course authoring, competency
                mapping, and trainee learning workflows.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => toast.info('Session status', 'All UI primitives active.')}
            >
              Show Toast
            </Button>
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
              Publish Course
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Primary Surface: Course Catalog Table */}
        <section aria-labelledby="catalog-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="catalog-heading" className="text-base font-semibold text-ink">
                Course Catalog &amp; Data Table
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Search, filter, sort, loading skeleton, and empty state recovery.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setTableLoading(v => !v)}>
              {tableLoading ? 'Show Courses' : 'Preview Skeleton'}
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Search courses"
              placeholder="Filter by title or subject..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              leftAddon={<Search className="h-4 w-4" />}
              containerClassName="sm:col-span-2"
            />
            <Select
              label="Status"
              placeholder="All statuses"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              options={[
                { value: 'published', label: 'Published' },
                { value: 'draft', label: 'Draft' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>

          <Table
            columns={columns}
            data={visibleCourses}
            loading={tableLoading}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={(key, order) => {
              setSortBy(key);
              setSortOrder(order);
            }}
            emptyTitle="No matching courses"
            emptyDescription="Clear the search query or status filter to view all courses."
            emptyAction={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                }}
              >
                Clear Filters
              </Button>
            }
          />
          <Pagination page={page} totalPages={7} total={134} limit={20} onPageChange={setPage} />
        </section>

        {/* Form Validation & Recovery */}
        <Card>
          <form onSubmit={handleFormSubmit} noValidate>
            <CardHeader>
              <CardTitle>Course Form Controls &amp; Validation Recovery</CardTitle>
              <CardDescription>
                Submit empty or short values to verify inline error messaging and instant recovery.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Course Title"
                required
                placeholder="e.g., Data Analytics 101"
                value={courseTitle}
                onChange={e => handleTitleChange(e.target.value)}
                leftAddon={<BookOpen className="h-4 w-4" />}
                error={formErrors.title}
                helperText="3 to 200 characters"
              />
              <Select
                label="Subject Taxonomy"
                required
                value={subject}
                onChange={e => handleSubjectChange(e.target.value)}
                options={SUBJECT_OPTIONS}
                error={formErrors.subject}
                helperText="Matches seeded subject taxonomy"
              />
            </CardContent>
            <CardFooter>
              <Button
                variant="ghost"
                onClick={() => {
                  setCourseTitle('');
                  setSubject('');
                  setFormErrors({});
                }}
              >
                Reset
              </Button>
              <Button type="submit">Save Draft</Button>
            </CardFooter>
          </form>
        </Card>

        {/* Balanced 2-Column Row: Buttons/Badges & Resource Upload */}
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Buttons &amp; Status Badges</CardTitle>
              <CardDescription>
                Locked single blue accent, neutral slate actions, and semantic statuses.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Delete</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm">Small</Button>
                <Button size="md">Medium</Button>
                <Button size="lg" loading>
                  Saving
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-surface-border pt-4">
                <Badge variant="neutral">Archived</Badge>
                <Badge variant="primary" dot>
                  In Progress
                </Badge>
                <Badge variant="success" dot>
                  Approved
                </Badge>
                <Badge variant="warning" dot>
                  Pending
                </Badge>
                <Badge variant="danger" dot>
                  Rejected
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Resource Upload</CardTitle>
              <CardDescription>
                Keyboard-accessible dropzone with file size validation and upload progress.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FileUpload
                label="Course Material"
                multiple
                files={files}
                progress={uploadProgress}
                onFilesSelected={handleFilesSelected}
                onRemove={idx => {
                  setFiles(prev => {
                    const next = prev.filter((_, i) => i !== idx);
                    if (next.length === 0) setUploadProgress(null);
                    return next;
                  });
                }}
              />
            </CardContent>
          </Card>
        </div>

        {/* Loading & Empty States Row */}
        <Card>
          <CardHeader>
            <CardTitle>Loading &amp; Empty States</CardTitle>
            <CardDescription>Consistent placeholders and zero-data guidance.</CardDescription>
          </CardHeader>
          <CardContent className="grid items-stretch gap-4 sm:grid-cols-2">
            <SkeletonCard />
            <EmptyState
              title="No announcements yet"
              description="Published announcements and training achievements will appear here."
              action={
                <Button size="sm" variant="outline" onClick={() => setModalOpen(true)}>
                  Create Announcement
                </Button>
              }
            />
          </CardContent>
        </Card>
      </main>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm Course Publication"
        description="Published courses become visible to all approved trainees in the catalog."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setModalOpen(false);
                toast.success('Course published', 'Trainees can now enroll.');
              }}
            >
              Publish Course
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Once published, enrolled trainees can access assigned library items and subject
          assessments. Press{' '}
          <kbd className="rounded border border-surface-border px-1.5 py-0.5 font-mono text-xs">
            Esc
          </kbd>{' '}
          or click Cancel to return.
        </p>
      </Modal>
    </div>
  );
}

export default ComponentDemoPage;
