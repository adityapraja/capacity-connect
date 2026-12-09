const VARIANT_CLASSES = {
  neutral: 'bg-white/55 text-ink-muted border-surface-border',
  primary: 'bg-primary-100/80 text-primary-700 border-primary-400/50',
  success: 'bg-success-50 text-success-700 border-success-100',
  warning: 'bg-warning-50 text-warning-700 border-warning-100',
  danger: 'bg-danger-50 text-danger-700 border-danger-100',
};

const DOT_CLASSES = {
  neutral: 'bg-ink-subtle',
  primary: 'bg-primary-700',
  success: 'bg-success-600',
  warning: 'bg-warning-600',
  danger: 'bg-danger-600',
};

const SIZE_CLASSES = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
};

export function Badge({
  children,
  variant = 'neutral',
  size = 'sm',
  dot = false,
  className = '',
  ...props
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border font-medium',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral,
        SIZE_CLASSES[size] || SIZE_CLASSES.sm,
        className,
      ].join(' ')}
      {...props}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[variant] || DOT_CLASSES.neutral}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export default Badge;
