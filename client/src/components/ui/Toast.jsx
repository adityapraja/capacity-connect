'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const VARIANT_STYLES = {
  info: {
    container: 'border-primary-200 bg-surface text-ink',
    icon: <Info className="h-5 w-5 text-primary-700" aria-hidden="true" />,
  },
  success: {
    container: 'border-success-100 bg-surface text-ink',
    icon: <CheckCircle2 className="h-5 w-5 text-success-600" aria-hidden="true" />,
  },
  warning: {
    container: 'border-warning-100 bg-surface text-ink',
    icon: <AlertTriangle className="h-5 w-5 text-warning-600" aria-hidden="true" />,
  },
  error: {
    container: 'border-danger-100 bg-surface text-ink',
    icon: <AlertCircle className="h-5 w-5 text-danger-700" aria-hidden="true" />,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback(id => {
    setToasts(prev => prev.filter(item => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ title, description = '', variant = 'info', duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts(prev => [...prev, { id, title, description, variant }]);

      if (duration > 0) {
        setTimeout(() => {
          dismiss(id);
        }, duration);
      }

      return id;
    },
    [dismiss]
  );

  const api = useMemo(() => {
    const fn = options => notify(options);
    fn.success = (title, description) => notify({ title, description, variant: 'success' });
    fn.error = (title, description) => notify({ title, description, variant: 'error' });
    fn.warning = (title, description) => notify({ title, description, variant: 'warning' });
    fn.info = (title, description) => notify({ title, description, variant: 'info' });
    fn.dismiss = dismiss;
    return fn;
  }, [notify, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map(item => {
          const style = VARIANT_STYLES[item.variant] || VARIANT_STYLES.info;
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-card border p-4 shadow-modal ${style.container}`}
            >
              <div className="shrink-0 pt-0.5">{style.icon}</div>
              <div className="min-w-0 flex-1">
                {item.title && <p className="text-sm font-semibold text-ink">{item.title}</p>}
                {item.description && (
                  <p className="mt-0.5 text-xs text-ink-muted">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="rounded-control p-1 text-ink-subtle hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

export default ToastProvider;
