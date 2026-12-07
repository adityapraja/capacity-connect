import { Suspense, lazy, useEffect } from 'react';
import { createBrowserRouter, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ProtectedRoute } from '../components/ProtectedRoute.jsx';
import { ToastProvider } from '../components/index.js';
import { DashboardLayout, PublicLayout } from '../layouts/index.js';
import { authApi } from '../features/auth/index.js';
import {
  clearAuth,
  finishBootstrap,
  selectAuth,
  setAuth,
  startBootstrap,
} from '../features/auth/authSlice.js';
import { notificationsApi } from '../features/notifications/index.js';
import { NotFoundPage, ServerErrorPage } from '../features/errors/index.js';

function lazyNamed(loader, exportName) {
  return lazy(() => loader().then(mod => ({ default: mod[exportName] || mod.default })));
}

const HomePage = lazyNamed(() => import('../features/home/HomePage.jsx'), 'HomePage');
const CourseCatalogPage = lazyNamed(
  () => import('../features/courses/CourseCatalogPage.jsx'),
  'CourseCatalogPage'
);
const CourseDetailPage = lazyNamed(
  () => import('../features/courses/CourseDetailPage.jsx'),
  'CourseDetailPage'
);
const CoursesManagerPage = lazyNamed(
  () => import('../features/courses/CoursesManagerPage.jsx'),
  'CoursesManagerPage'
);
const SubjectsManagerPage = lazyNamed(
  () => import('../features/subjects/SubjectsManagerPage.jsx'),
  'SubjectsManagerPage'
);
const CompetencyMatrixPage = lazyNamed(
  () => import('../features/competency/CompetencyMatrixPage.jsx'),
  'CompetencyMatrixPage'
);
const TrainerCompetencyPage = lazyNamed(
  () => import('../features/competency/TrainerCompetencyPage.jsx'),
  'TrainerCompetencyPage'
);
const LibraryPage = lazyNamed(() => import('../features/library/LibraryPage.jsx'), 'LibraryPage');
const AnnouncementsManagerPage = lazyNamed(
  () => import('../features/announcements/AnnouncementsManagerPage.jsx'),
  'AnnouncementsManagerPage'
);
const AuditLogViewerPage = lazyNamed(
  () => import('../features/audit/AuditLogViewerPage.jsx'),
  'AuditLogViewerPage'
);
const FeedbackPage = lazyNamed(
  () => import('../features/feedback/FeedbackPage.jsx'),
  'FeedbackPage'
);
const TrainerFeedbackPage = lazyNamed(
  () => import('../features/feedback/TrainerFeedbackPage.jsx'),
  'TrainerFeedbackPage'
);
const ModerationPage = lazyNamed(
  () => import('../features/feedback/ModerationPage.jsx'),
  'ModerationPage'
);

const LoginPage = lazyNamed(() => import('../features/auth/LoginPage.jsx'), 'LoginPage');
const SignupPage = lazyNamed(() => import('../features/auth/SignupPage.jsx'), 'SignupPage');
const PendingApprovalPage = lazyNamed(
  () => import('../features/auth/PendingApprovalPage.jsx'),
  'PendingApprovalPage'
);
const ForgotPasswordPage = lazyNamed(
  () => import('../features/auth/ForgotPasswordPage.jsx'),
  'ForgotPasswordPage'
);
const ResetPasswordPage = lazyNamed(
  () => import('../features/auth/ResetPasswordPage.jsx'),
  'ResetPasswordPage'
);
const VerifyEmailPage = lazyNamed(
  () => import('../features/auth/VerifyEmailPage.jsx'),
  'VerifyEmailPage'
);
const AccountSettingsPage = lazyNamed(
  () => import('../features/auth/ChangePasswordPage.jsx'),
  'AccountSettingsPage'
);

const AdminDashboardPage = lazyNamed(
  () => import('../features/admin-analytics/AdminDashboardPage.jsx'),
  'AdminDashboardPage'
);
const PendingApprovalsPage = lazyNamed(
  () => import('../features/admin-users/PendingApprovalsPage.jsx'),
  'PendingApprovalsPage'
);
const UserManagementPage = lazyNamed(
  () => import('../features/admin-users/UserManagementPage.jsx'),
  'UserManagementPage'
);
const ProfileBuilderPage = lazyNamed(
  () => import('../features/profile/ProfileBuilderPage.jsx'),
  'ProfileBuilderPage'
);
const PublicProfilePage = lazyNamed(
  () => import('../features/profile/PublicProfilePage.jsx'),
  'PublicProfilePage'
);
const NotificationsPage = lazyNamed(
  () => import('../features/notifications/NotificationsPage.jsx'),
  'NotificationsPage'
);
const HelpGuidePage = lazyNamed(
  () => import('../features/help/HelpGuidePage.jsx'),
  'HelpGuidePage'
);

const AssessmentList = lazyNamed(
  () => import('../features/attempts/AssessmentList.jsx'),
  'AssessmentList'
);
const AttemptScreen = lazyNamed(
  () => import('../features/attempts/AttemptScreen.jsx'),
  'AttemptScreen'
);
const ResultPage = lazyNamed(() => import('../features/attempts/ResultPage.jsx'), 'ResultPage');
const TrainerDashboard = lazyNamed(
  () => import('../features/trainer-monitoring/TrainerDashboard.jsx'),
  'TrainerDashboard'
);
const ParticipationPage = lazyNamed(
  () => import('../features/trainer-monitoring/ParticipationPage.jsx'),
  'ParticipationPage'
);
const PerformancePage = lazyNamed(
  () => import('../features/trainer-monitoring/PerformancePage.jsx'),
  'PerformancePage'
);
const MyResultsPage = lazyNamed(
  () => import('../features/trainer-monitoring/MyResultsPage.jsx'),
  'MyResultsPage'
);
const MyCertificatesPage = lazyNamed(
  () => import('../features/certificates/MyCertificatesPage.jsx'),
  'MyCertificatesPage'
);
const CertificateVerificationPage = lazyNamed(
  () => import('../features/certificates/CertificateVerificationPage.jsx'),
  'CertificateVerificationPage'
);
const MyLearning = lazyNamed(() => import('../features/courses/MyLearning.jsx'), 'MyLearning');
const QuestionnaireList = lazyNamed(
  () => import('../features/questionnaires/QuestionnaireList.jsx'),
  'QuestionnaireList'
);
const QuestionnaireBuilder = lazyNamed(
  () => import('../features/questionnaires/QuestionnaireBuilder.jsx'),
  'QuestionnaireBuilder'
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[240px] items-center justify-center text-sm text-ink-muted"
    >
      Loading view…
    </div>
  );
}

const publicRoutes = [
  { path: '/', element: <HomePage /> },
  { path: '/courses', element: <CourseCatalogPage /> },
  { path: '/courses/:id', element: <CourseDetailPage /> },
  { path: '/help', element: <HelpGuidePage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/pending-approval', element: <PendingApprovalPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/certificates/verify', element: <CertificateVerificationPage /> },
  { path: '/certificates/verify/:code', element: <CertificateVerificationPage /> },
];

const authProtectedRoutes = [
  { path: '/settings', element: <AccountSettingsPage /> },
  { path: '/change-password', element: <AccountSettingsPage /> },
  { path: '/notifications', element: <NotificationsPage /> },
  { path: '/library', element: <LibraryPage /> },
  { path: '/profile', element: <ProfileBuilderPage /> },
  { path: '/profiles/:userId', element: <PublicProfilePage /> },
];

const traineeRoutes = [
  { path: '/trainee/dashboard', element: <TraineeDashboard /> },
  { path: '/trainee/profile', element: <ProfileBuilderPage /> },
  { path: '/trainee/courses', element: <CourseCatalogPage /> },
  { path: '/trainee/courses/:id', element: <CourseDetailPage /> },
  { path: '/trainee/learning', element: <MyLearning /> },
  { path: '/trainee/assessments', element: <AssessmentList /> },
  { path: '/trainee/assessments/:id/attempt', element: <AttemptScreen /> },
  { path: '/trainee/results/:id', element: <ResultPage /> },
  { path: '/trainee/results', element: <MyResultsPage /> },
  { path: '/trainee/feedback', element: <FeedbackPage /> },
  { path: '/trainee/certificates', element: <MyCertificatesPage /> },
];

const trainerRoutes = [
  { path: '/trainer/dashboard', element: <TrainerDashboard /> },
  { path: '/trainer/profile', element: <ProfileBuilderPage /> },
  { path: '/trainer/competency', element: <TrainerCompetencyPage /> },
  { path: '/trainer/questionnaires', element: <QuestionnaireList /> },
  { path: '/trainer/questionnaires/create', element: <QuestionnaireBuilder /> },
  { path: '/trainer/questionnaires/:id/edit', element: <QuestionnaireBuilder /> },
  { path: '/trainer/questionnaires/:id', element: <QuestionnaireBuilder /> },
  { path: '/trainer/questionnaires/:id/participation', element: <ParticipationPage /> },
  { path: '/trainer/questionnaires/:id/performance', element: <PerformancePage /> },
  { path: '/trainer/library', element: <LibraryPage /> },
  { path: '/trainer/feedback', element: <TrainerFeedbackPage /> },
];

const adminRoutes = [
  { path: '/admin/dashboard', element: <AdminDashboardPage /> },
  { path: '/admin/users', element: <UserManagementPage /> },
  { path: '/admin/users/pending', element: <PendingApprovalsPage /> },
  { path: '/admin/subjects', element: <SubjectsManagerPage /> },
  { path: '/admin/courses', element: <CoursesManagerPage /> },
  { path: '/admin/competency', element: <CompetencyMatrixPage /> },
  { path: '/admin/announcements', element: <AnnouncementsManagerPage /> },
  { path: '/admin/moderation', element: <ModerationPage /> },
  { path: '/admin/analytics', element: <AdminDashboardPage /> },
  { path: '/admin/audit-logs', element: <AuditLogViewerPage /> },
];

function roleRoutes(routes, roles) {
  return routes.map(r => ({
    ...r,
    element: <ProtectedRoute roles={roles}>{r.element}</ProtectedRoute>,
  }));
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <ServerErrorPage />,
    children: [
      ...publicRoutes,
      ...roleRoutes(authProtectedRoutes, ['trainee', 'trainer', 'admin']),
      ...roleRoutes(traineeRoutes, ['trainee']),
      ...roleRoutes(trainerRoutes, ['trainer']),
      ...roleRoutes(adminRoutes, ['admin']),
      { path: '/500', element: <ServerErrorPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

function RootLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useSelector(selectAuth);

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.list({ unread: true, page: 1, limit: 1 }),
    enabled: Boolean(isAuthenticated),
    refetchInterval: 60000,
  });
  const unreadNotifications = unreadData?.meta?.unreadCount ?? unreadData?.meta?.total ?? 0;

  useEffect(() => {
    let cancelled = false;
    async function restoreSession() {
      dispatch(startBootstrap());
      try {
        const res = await authApi.refresh();
        if (!cancelled && res?.data?.accessToken) {
          dispatch(setAuth(res.data));
          return;
        }
      } catch {
        // No active refresh cookie; remain signed out.
      }
      if (!cancelled) {
        dispatch(finishBootstrap());
      }
    }
    restoreSession();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear client state regardless of server logout errors.
    }
    queryClient.removeQueries({ queryKey: ['notifications'] });
    dispatch(clearAuth());
    navigate('/login', { replace: true });
  };

  const isPublicPath =
    location.pathname === '/' ||
    location.pathname === '/login' ||
    location.pathname === '/signup' ||
    location.pathname === '/pending-approval' ||
    location.pathname === '/forgot-password' ||
    location.pathname === '/reset-password' ||
    location.pathname === '/verify-email' ||
    location.pathname.startsWith('/certificates/verify');

  const content = (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Outlet />
    </Suspense>
  );

  const layout =
    isAuthenticated && !isPublicPath ? (
      <DashboardLayout
        user={user}
        unreadNotifications={unreadNotifications}
        currentPath={location.pathname}
        onNavigate={href => navigate(href)}
        onLogout={handleLogout}
      >
        {content}
      </DashboardLayout>
    ) : (
      <PublicLayout currentPath={location.pathname} onNavigate={href => navigate(href)}>
        {content}
      </PublicLayout>
    );

  return <ToastProvider>{layout}</ToastProvider>;
}

function TraineeDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">My Learning Dashboard</h1>
        <p className="text-sm text-ink-muted">
          Track your active courses, upcoming assessments, and earned certificates
        </p>
      </div>
      <MyLearning />
    </div>
  );
}
