'use client';

import { forwardRef, useId } from 'react';

export const Input = forwardRef(function Input(
  {
    id,
    label,
    error,
    helperText,
    required = false,
    leftAddon = null,
    rightAddon = null,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const describedBy =
    [error ? errorId : null, helperText ? helperId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`w-full ${containerClassName}`}>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
          {required && (
            <span className="ml-0.5 text-danger-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative flex items-center">
        {leftAddon && (
          <span className="pointer-events-none absolute left-3 text-ink-subtle" aria-hidden="true">
            {leftAddon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={[
            'block w-full rounded-control border bg-surface py-2 text-sm text-ink placeholder:text-ink-subtle',
            'transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0',
            'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
            leftAddon ? 'pl-9' : 'pl-3',
            rightAddon ? 'pr-9' : 'pr-3',
            error
              ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-100'
              : 'border-surface-border focus:border-primary-600 focus:ring-primary-100',
            className,
          ].join(' ')}
          {...props}
        />
        {rightAddon && (
          <span className="absolute right-3 text-ink-subtle" aria-hidden="true">
            {rightAddon}
          </span>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-danger-700">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={helperId} className="mt-1 text-xs text-ink-subtle">
          {helperText}
        </p>
      )}
    </div>
  );
});

export default Input;
