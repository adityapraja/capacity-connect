export function Card({ children, className = '', ...props }) {
  return (
    <div
      className={`rounded-card border border-surface-border bg-surface shadow-card ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div className={`border-b border-surface-border px-5 py-4 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ as: Tag = 'h3', children, className = '', ...props }) {
  return (
    <Tag className={`text-base font-semibold text-ink ${className}`} {...props}>
      {children}
    </Tag>
  );
}

export function CardDescription({ children, className = '', ...props }) {
  return (
    <p className={`mt-1 text-sm text-ink-muted ${className}`} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...props }) {
  return (
    <div className={`px-5 py-4 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div
      className={`flex items-center justify-end gap-2 border-t border-surface-border bg-surface-subtle px-5 py-3 rounded-b-card ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export default Card;
