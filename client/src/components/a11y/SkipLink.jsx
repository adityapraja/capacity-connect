export function SkipLink({ targetId = 'main-content', label = 'Skip to main content' }) {
  return (
    <a
      href={`#${targetId}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-primary-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-modal focus:outline-none focus:ring-2 focus:ring-primary-400"
    >
      {label}
    </a>
  );
}

export function LiveRegion({ message = '', politeness = 'polite', className = 'sr-only' }) {
  return (
    <div role="status" aria-live={politeness} aria-atomic="true" className={className}>
      {message}
    </div>
  );
}
