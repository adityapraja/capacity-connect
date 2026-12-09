import { Link } from 'react-router-dom';
import { AlertTriangle, Home, Mail, RefreshCw } from 'lucide-react';
import { Button, Card, CardContent } from '../../components/index.js';

export function ServerErrorPage({ onRetry }) {
  const handleRetry = () => {
    if (typeof onRetry === 'function') {
      onRetry();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <section
      role="alert"
      aria-labelledby="server-error-heading"
      className="flex min-h-[65vh] items-center justify-center px-4 py-12"
    >
      <Card className="w-full max-w-lg text-center">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger-50 text-danger-700">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wider text-danger-700">
              500 — Unexpected Error
            </p>
            <h1 id="server-error-heading" className="text-2xl font-bold text-ink sm:text-3xl">
              Something went wrong on our end
            </h1>
            <p className="text-sm text-ink-muted">
              Your progress is safe. Try reloading this page, or contact support if the problem
              continues.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              onClick={handleRetry}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              className="w-full sm:w-auto min-h-[44px]"
            >
              Try Again
            </Button>
            <Link to="/" className="w-full sm:w-auto">
              <Button
                variant="outline"
                leftIcon={<Home className="h-4 w-4" />}
                className="w-full sm:w-auto min-h-[44px]"
              >
                Go to Home
              </Button>
            </Link>
          </div>

          <div className="border-t border-surface-border pt-4 text-xs text-ink-muted">
            Need help?{' '}
            <a
              href="mailto:support@capacityconnect.org?subject=Capacity%20Connect%20Error%20Report"
              className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 rounded"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Contact Support
            </a>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

export default ServerErrorPage;
