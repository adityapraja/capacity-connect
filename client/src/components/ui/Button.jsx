'use client';

import { forwardRef } from 'react';
import { LoaderCircle } from 'lucide-react';

const VARIANT_CLASSES = {
  primary: 'cc-btn-primary text-[#f8f4ed] border-primary-800/40',
  secondary:
    'bg-surface-muted/85 text-ink hover:bg-surface-border/60 border-surface-border shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]',
  outline:
    'bg-white/50 text-ink border-surface-border hover:bg-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]',
  ghost:
    'bg-transparent text-ink-muted hover:bg-surface-muted/70 hover:text-ink border-transparent',
  danger: 'bg-danger-700 text-[#f8f4ed] hover:bg-danger-800 border-transparent',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-base gap-2',
};

export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading = false,
    disabled = false,
    leftIcon = null,
    rightIcon = null,
    className = '',
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center rounded-control border font-medium transition-colors duration-200 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && (
          <span className="inline-flex shrink-0" aria-hidden="true">
            {leftIcon}
          </span>
        )
      )}
      <span>{children}</span>
      {!loading && rightIcon && (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {rightIcon}
        </span>
      )}
    </button>
  );
});

export default Button;
