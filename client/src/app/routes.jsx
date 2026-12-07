import { useEffect } from 'react';
import { createBrowserRouter, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ProtectedRoute } from '../components/ProtectedRoute.jsx';
import { ToastProvider } from '../components/index.js';
import { DashboardLayout, PublicLayout } from '../layouts/index.js';
import {
  AccountSettingsPage,
  ForgotPasswordPage,
  LoginPage,
  PendingApprovalPage,
  ResetPasswordPage,
  SignupPage,
  VerifyEmailPage,
  authApi,
} from '../features/auth/index.js';
import {
  clearAuth,
  finishBootstrap,
  selectAuth,
  setAuth,
  startBootstrap,
} from '../features/auth/authSlice.js';
import { AdminDashboardPage } from '../features/admin-analytics/index.js';
import { PendingApprovalsPage, UserManagementPage } from '../features/admin-users/index.js';
import { AnnouncementsManagerPage } from '../features/announcements/index.js';
import { AuditLogViewerPage } from '../features/audit/index.js';
import { ProfileBuilderPage, PublicProfilePage } from '../features/profile/index.js';
import { CompetencyMatrixPage, TrainerCompetencyPage } from '../features/competency/index.js';
import {
  CourseCatalogPage,
  CourseDetailPage,
  CoursesManagerPage,
  MyLearning,
} from '../features/courses/index.js';
import { QuestionnaireList, QuestionnaireBuilder } from '../features/questionnaires/index.js';
import { FeedbackPage, ModerationPage, TrainerFeedbackPage } from '../features/feedback/index.js';
import { HomePage } from '../features/home/index.js';
import { LibraryPage } from '../features/library/index.js';
import { NotificationsPage, notificationsApi } from '../features/notifications/index.js';
import { SubjectsManagerPage } from '../features/subjects/index.js';
import { AssessmentList, AttemptScreen, ResultPage } from '../features/attempts/index.js';
import {
  TrainerDashboard,
  ParticipationPage,
  PerformancePage,
  MyResultsPage,
} from '../features/trainer-monitoring/index.js';
import { MyCertificatesPage, CertificateVerificationPage } from '../features/certificates/index.js';
import { NotFoundPage, ServerErrorPage } from '../features/errors/index.js';

const publicRoutes = [
  { path: '/', element: <HomePage /> },
  { path: '/courses', element: <CourseCatalogPage /> },
  { path: '/courses/:id', element: <CourseDetailPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/pending-approval', element: <PendingApprovalPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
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

  const layout =
    isAuthenticated && !isPublicPath ? (
      <DashboardLayout
        user={user}
        unreadNotifications={unreadNotifications}
        currentPath={location.pathname}
        onNavigate={href => navigate(href)}
        onLogout={handleLogout}
      >
        <Outlet />
      </DashboardLayout>
    ) : (
      <PublicLayout currentPath={location.pathname} onNavigate={href => navigate(href)}>
        <Outlet />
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
