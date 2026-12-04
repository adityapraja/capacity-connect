import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute.jsx';

const publicRoutes = [
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/certificates/verify/:code', element: <VerifyCertificatePage /> },
];

const traineeRoutes = [
  { path: '/trainee/dashboard', element: <TraineeDashboard /> },
  { path: '/trainee/profile', element: <ProfileBuilder /> },
  { path: '/trainee/courses', element: <CourseCatalog /> },
  { path: '/trainee/courses/:id', element: <CourseDetail /> },
  { path: '/trainee/learning', element: <MyLearning /> },
  { path: '/trainee/assessments', element: <AssessmentList /> },
  { path: '/trainee/assessments/:id/attempt', element: <AttemptScreen /> },
  { path: '/trainee/results/:id', element: <ResultPage /> },
  { path: '/trainee/feedback', element: <FeedbackPage /> },
  { path: '/trainee/certificates', element: <MyCertificates /> },
];

const trainerRoutes = [
  { path: '/trainer/dashboard', element: <TrainerDashboard /> },
  { path: '/trainer/profile', element: <TrainerProfile /> },
  { path: '/trainer/questionnaires', element: <QuestionnaireList /> },
  { path: '/trainer/questionnaires/create', element: <QuestionnaireBuilder /> },
  { path: '/trainer/questionnaires/:id', element: <QuestionnaireDetail /> },
  { path: '/trainer/questionnaires/:id/participation', element: <ParticipationPage /> },
  { path: '/trainer/questionnaires/:id/performance', element: <PerformancePage /> },
  { path: '/trainer/library', element: <LibraryManager /> },
];

const adminRoutes = [
  { path: '/admin/dashboard', element: <AdminDashboard /> },
  { path: '/admin/users', element: <UserManagement /> },
  { path: '/admin/users/pending', element: <PendingApprovals /> },
  { path: '/admin/subjects', element: <SubjectsManager /> },
  { path: '/admin/courses', element: <CoursesManager /> },
  { path: '/admin/competency', element: <CompetencyManager /> },
  { path: '/admin/announcements', element: <AnnouncementsManager /> },
  { path: '/admin/analytics', element: <AnalyticsDashboard /> },
  { path: '/admin/audit-logs', element: <AuditLogViewer /> },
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
    children: [
      ...publicRoutes,
      ...roleRoutes(traineeRoutes, ['trainee']),
      ...roleRoutes(trainerRoutes, ['trainer']),
      ...roleRoutes(adminRoutes, ['admin']),
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

function RootLayout() {
  return <div>RootLayout</div>;
}
function HomePage() {
  return <div>HomePage</div>;
}
function LoginPage() {
  return <div>LoginPage</div>;
}
function SignupPage() {
  return <div>SignupPage</div>;
}
function ForgotPasswordPage() {
  return <div>ForgotPasswordPage</div>;
}
function ResetPasswordPage() {
  return <div>ResetPasswordPage</div>;
}
function VerifyCertificatePage() {
  return <div>VerifyCertificatePage</div>;
}
function TraineeDashboard() {
  return <div>TraineeDashboard</div>;
}
function ProfileBuilder() {
  return <div>ProfileBuilder</div>;
}
function CourseCatalog() {
  return <div>CourseCatalog</div>;
}
function CourseDetail() {
  return <div>CourseDetail</div>;
}
function MyLearning() {
  return <div>MyLearning</div>;
}
function AssessmentList() {
  return <div>AssessmentList</div>;
}
function AttemptScreen() {
  return <div>AttemptScreen</div>;
}
function ResultPage() {
  return <div>ResultPage</div>;
}
function FeedbackPage() {
  return <div>FeedbackPage</div>;
}
function MyCertificates() {
  return <div>MyCertificates</div>;
}
function TrainerDashboard() {
  return <div>TrainerDashboard</div>;
}
function TrainerProfile() {
  return <div>TrainerProfile</div>;
}
function QuestionnaireList() {
  return <div>QuestionnaireList</div>;
}
function QuestionnaireBuilder() {
  return <div>QuestionnaireBuilder</div>;
}
function QuestionnaireDetail() {
  return <div>QuestionnaireDetail</div>;
}
function ParticipationPage() {
  return <div>ParticipationPage</div>;
}
function PerformancePage() {
  return <div>PerformancePage</div>;
}
function LibraryManager() {
  return <div>LibraryManager</div>;
}
function AdminDashboard() {
  return <div>AdminDashboard</div>;
}
function UserManagement() {
  return <div>UserManagement</div>;
}
function PendingApprovals() {
  return <div>PendingApprovals</div>;
}
function SubjectsManager() {
  return <div>SubjectsManager</div>;
}
function CoursesManager() {
  return <div>CoursesManager</div>;
}
function CompetencyManager() {
  return <div>CompetencyManager</div>;
}
function AnnouncementsManager() {
  return <div>AnnouncementsManager</div>;
}
function AnalyticsDashboard() {
  return <div>AnalyticsDashboard</div>;
}
function AuditLogViewer() {
  return <div>AuditLogViewer</div>;
}
