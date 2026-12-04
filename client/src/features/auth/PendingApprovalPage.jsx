import { Clock } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/index.js';

export function PendingApprovalPage() {
  const location = useLocation();
  const email = location.state?.email;

  return (
    <div className="mx-auto max-w-md py-10">
      <Card>
        <CardHeader>
          <div className="mb-2 flex items-center gap-2">
            <Clock className="h-5 w-5 text-warning-600" aria-hidden="true" />
            <Badge variant="warning">Pending Approval</Badge>
          </div>
          <CardTitle as="h1">Registration received</CardTitle>
          <CardDescription>
            {email
              ? `Your account for ${email} is awaiting administrator approval.`
              : 'Your account is awaiting administrator approval.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-ink-muted">
          <p>
            Once an administrator reviews and approves your request, you will receive an email
            notification and can sign in to Capacity Connect.
          </p>
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center rounded-control bg-primary-600 px-4 py-2 font-medium text-white hover:bg-primary-700"
          >
            Back to Sign in
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default PendingApprovalPage;
